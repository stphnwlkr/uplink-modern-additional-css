import { EditorView, crosshairCursor, drawSelection, dropCursor, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, keymap, lineNumbers, rectangularSelection, tooltips } from '@codemirror/view';
import { acceptCompletion, autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, selectedCompletion, snippetCompletion } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { cssCompletionSource, cssLanguage } from '@codemirror/lang-css';
import { bracketMatching, codeFolding, defaultHighlightStyle, foldGutter, foldKeymap, HighlightStyle, indentOnInput, syntaxHighlighting, syntaxTree } from '@codemirror/language';
import { lintKeymap } from '@codemirror/lint';
import { tags } from '@lezer/highlight';
import { Annotation, Compartment, EditorSelection, EditorState, StateEffect, Transaction } from '@codemirror/state';
import { oneDarkTheme } from '@codemirror/theme-one-dark';
import { closeSearchPanel, highlightSelectionMatches, openSearchPanel, searchKeymap, searchPanelOpen } from '@codemirror/search';

const siteWideSelector = '.global-styles-ui-screen-css textarea';
const blockFieldSelector = '.block-editor-global-styles-advanced-panel__custom-css-input textarea';
const selector = `${siteWideSelector}, ${blockFieldSelector}`;

const fromWordPress = Annotation.define();
const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
const { __, sprintf } = window.wp.i18n;

const blockNameMarker = 'uma-block-name-placeholder';
const blockHelpPatterns = [
    ['block-type', __('Add your own CSS to customize the appearance of the %s block. You do not need to include a CSS selector, just add the property and value.')],
    ['block-instance', __('Add your own CSS to customize the appearance of the %s block. You do not need to include a CSS selector, just add the property and value, e.g. color: red;.')],
].map(([scope, help]) => [scope, ...sprintf(help, blockNameMarker).split(blockNameMarker)]);

function fieldScope(field) {
    if (field.matches(siteWideSelector)) {
        return 'site-wide';
    }

    // WordPress shares this textarea across block and element style panels.
    const helpIds = field.getAttribute('aria-describedby')?.split(/\s+/) ?? [];
    for (const id of helpIds) {
        const help = document.getElementById(id)?.textContent;
        const match = help && blockHelpPatterns.find(([, start, end]) =>
            end !== undefined && help.startsWith(start) && help.endsWith(end));
        if (match) {
            return match[0];
        }
    }
    return null;
}
const { Tooltip } = window.wp.components;
const { createElement, createRoot } = window.wp.element;
const coreIcons = window['uma-editor-icons'] ?? {};
const iconPaths = {
    expand: 'M9 4H4v5M15 4h5v5M20 15v5h-5M4 15v5h5',
    close: 'm6 6 12 12M18 6 6 18',
    search: 'M14.5 14.5 20 20M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
    sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19m11-7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    moon: 'M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z',
};
const editors = new Map();
const themeKey = 'uma-editor-theme';

function previewVariableNames() {
    const preview = document.querySelector('iframe[name="editor-canvas"]')?.contentDocument;
    const names = new Set();
    if (!preview?.defaultView) {
        return names;
    }

    for (const element of [preview.documentElement, preview.body, preview.querySelector('.editor-styles-wrapper')]) {
        if (!element) {
            continue;
        }

        for (const name of preview.defaultView.getComputedStyle(element)) {
            if (name.startsWith('--')) {
                names.add(name);
            }
        }
    }
    return names;
}

function completeCss(context) {
    const { state, pos, explicit } = context;
    const standard = cssCompletionSource(context);
    let node = syntaxTree(state).resolveInner(pos, -1);
    while (node && node.name !== 'ArgList') {
        node = node.parent;
    }
    const callee = node?.prevSibling;
    if (callee?.name !== 'Callee' ||
        state.sliceDoc(callee.from, callee.to).toLowerCase() !== 'var') {
        return standard;
    }

    const argument = state.sliceDoc(node.from + 1, pos);
    const prefix = /^\s*(-(?:-[\w\u0080-\uFFFF-]*)?)?$/.exec(argument);
    if (!prefix || (!explicit && !prefix[1])) {
        return standard;
    }

    const options = new Map();
    for (const option of standard?.options ?? []) {
        if (option.label.startsWith('--')) {
            options.set(option.label, option);
        }
    }
    for (const name of previewVariableNames()) {
        if (!options.has(name)) {
            options.set(name, { label: name, type: 'variable' });
        }
    }

    return {
        from: pos - (prefix[1]?.length ?? 0),
        options: [...options.values()],
        validFor: /^(?:-(?:-[\w\u0080-\uFFFF-]*)?)?$/,
    };
}

const functionSnippets = [
    snippetCompletion('min(${1:100%}, ${2:60rem})${0}', {
        label: 'min',
        displayLabel: __('min(fluid, cap)', 'uplink-modern-additional-css'),
        info: __('Uses the smaller value. Try min(100%, 60rem) for a width that fits its container and stops growing at 60rem.', 'uplink-modern-additional-css'),
        detail: __('Snippet', 'uplink-modern-additional-css'),
        type: 'function',
        boost: 20,
    }),
    snippetCompletion('max(${1:1rem}, ${2:2vw})${0}', {
        label: 'max',
        displayLabel: __('max(floor, fluid)', 'uplink-modern-additional-css'),
        info: __('Uses the larger value. Try max(1rem, 2vw) for spacing that grows with the viewport and stays at least 1rem.', 'uplink-modern-additional-css'),
        detail: __('Snippet', 'uplink-modern-additional-css'),
        type: 'function',
        boost: 20,
    }),
    snippetCompletion('clamp(${1:min}, ${2:preferred}, ${3:max})${0}', {
        label: 'clamp',
        displayLabel: 'clamp(min, preferred, max)',
        detail: __('Snippet', 'uplink-modern-additional-css'),
        type: 'function',
        boost: 20,
    }),
    snippetCompletion('var(${1:--token}, ${2:fallback})${0}', {
        label: 'var',
        displayLabel: 'var(--token, fallback)',
        detail: __('Snippet', 'uplink-modern-additional-css'),
        type: 'function',
        boost: 20,
    }),
];

const blockSnippetHelp = {
    min: __('Uses the smaller value.', 'uplink-modern-additional-css'),
    max: __('Uses the larger value.', 'uplink-modern-additional-css'),
};
const blockFunctionSnippets = functionSnippets.map(({ info, ...snippet }) => ({
    ...snippet,
    cssHelp: blockSnippetHelp[snippet.label],
}));
const blockCompletionLayout = [
    tooltips({ position: 'absolute' }),
    autocompletion({
        addToOptions: [{
            position: 90,
            render(completion) {
                if (!completion.cssHelp) {
                    return null;
                }
                const help = document.createElement('span');
                help.className = 'uma-completion-help';
                help.textContent = completion.cssHelp;
                return help;
            },
        }],
    }),
];

function completeFunctionSnippet(context) {
    const { state, pos } = context;
    const word = context.matchBefore(/[\w-]+/);
    const node = syntaxTree(state).resolveInner(pos, -1);
    if (!word || node.name !== 'ValueName' || node.from !== word.from || node.to !== pos) {
        return null;
    }

    const snippets = syntaxTree(state).topNode.name === 'Styles' ? blockFunctionSnippets : functionSnippets;
    const options = snippets.filter((snippet) => snippet.label.startsWith(word.text.toLowerCase()));
    if (!options.length) {
        return null;
    }

    return {
        from: word.from,
        options,
        validFor: (text) => options.some((snippet) => snippet.label.startsWith(text.toLowerCase())),
    };
}

const acceptCssCompletionWithTab = keymap.of([{
    key: 'Tab',
    run(view) {
        const completion = selectedCompletion(view.state);
        return (completion?.type === 'property' || functionSnippets.includes(completion) || blockFunctionSnippets.includes(completion))
            && acceptCompletion(view);
    },
}]);

const variableToken = '--[\\w\\u0080-\\uFFFF-]+';
const numericToken = '[+-]?(?:[0-9]*\\.[0-9]+|[0-9]+)(?:e[+-]?[0-9]+)?(?:[a-zA-Z]+|%)?';
const calcShorthand = new RegExp(
    `^\\s*(${variableToken}(?:\\s+[-+*/]\\s+(?:${variableToken}|${numericToken}))+)\\s*$`
);
const variableTokens = new RegExp(variableToken, 'g');

const expandCalc = EditorView.inputHandler.of((view, from, to, text) => {
    if (text !== ';' || from !== to || view.composing || view.state.selection.ranges.length !== 1) {
        return false;
    }

    const { state } = view;
    let declaration = syntaxTree(state).resolveInner(from, -1);
    while (declaration && declaration.name !== 'Declaration') {
        declaration = declaration.parent;
    }
    const colon = declaration?.getChild(':');
    if (!colon || !declaration.getChild('PropertyName') || declaration.to > from) {
        return false;
    }

    const value = state.sliceDoc(colon.to, from);
    const expression = calcShorthand.exec(value)?.[1];
    if (!expression) {
        return false;
    }

    const start = colon.to + value.indexOf(expression);
    const expanded = `calc(${expression.replace(variableTokens, (name) => `var(${name})`)});`;
    view.dispatch({
        changes: { from: start, to: from, insert: expanded },
        selection: EditorSelection.cursor(start + expanded.length),
        userEvent: 'input.type',
    });
    return true;
});

function cssHighlighting(dark) {
    return syntaxHighlighting(HighlightStyle.define([
        { tag: [tags.comment, tags.meta], color: dark ? '#b8c2d3' : '#4f5664' },
        { tag: [tags.name, tags.propertyName, tags.variableName], color: dark ? '#bcd5ff' : '#922740' },
        { tag: [tags.className, tags.typeName, tags.tagName, tags.labelName], color: dark ? '#ffccab' : '#084e67' },
        { tag: [tags.number, tags.atom, tags.bool, tags.unit], color: dark ? '#d9bdff' : '#651c87' },
        { tag: [tags.keyword, tags.operator, tags.url], color: dark ? '#a1e3ee' : '#005664' },
        { tag: [tags.string, tags.escape, tags.color], color: dark ? '#bde5a4' : '#305b13' },
        { tag: tags.invalid, color: dark ? '#ffaeb5' : '#921e18', textDecoration: 'underline wavy' },
    ]));
}

const lightEditorTheme = cssHighlighting(false);
const darkEditorTheme = [oneDarkTheme, cssHighlighting(true)];

function configureSearchInput(input) {
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('autocapitalize', 'off');
}

function configureSearchPanel(view) {
    const search = view.dom.querySelector('.cm-search');
    if (!search) {
        return;
    }
    search.querySelectorAll('input.cm-textfield').forEach(configureSearchInput);
    const close = search.querySelector('button[name="close"]');
    if (close && !close.firstElementChild) {
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('viewBox', '0 0 24 24');
        icon.setAttribute('width', '16');
        icon.setAttribute('height', '16');
        icon.setAttribute('aria-hidden', 'true');
        icon.setAttribute('focusable', 'false');
        const path = document.createElementNS(icon.namespaceURI, 'path');
        path.setAttribute('d', iconPaths.close);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', 'currentColor');
        path.setAttribute('stroke-width', '2');
        icon.append(path);
        close.replaceChildren(icon);
        close.setAttribute('aria-label', __('Close find and replace', 'uplink-modern-additional-css'));
    }
}

const accessibleFolding = codeFolding({
    placeholderDOM(view, unfold) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'uma-unfold';
        button.setAttribute('aria-label', __('Unfold code', 'uplink-modern-additional-css'));
        const mark = document.createElement('span');
        mark.setAttribute('aria-hidden', 'true');
        mark.textContent = '…';
        button.append(mark);
        button.addEventListener('click', (event) => {
            view.focus();
            unfold(event);
        });
        return button;
    },
});

const editorSetup = [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightSpecialChars(),
    history(),
    foldGutter({
        markerDOM(open) {
            const marker = document.createElement('span');
            marker.className = 'uma-fold-chevron';
            marker.dataset.fold = open ? 'open' : 'closed';
            marker.title = open ? __('Fold code', 'uplink-modern-additional-css') : __('Unfold code', 'uplink-modern-additional-css');
            marker.setAttribute('aria-hidden', 'true');
            return marker;
        },
    }),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    indentOnInput(),
    syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
    bracketMatching(),
    closeBrackets(),
    autocompletion(),
    rectangularSelection(),
    crosshairCursor(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    keymap.of([
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...searchKeymap,
        ...historyKeymap,
        ...foldKeymap,
        ...completionKeymap,
        ...lintKeymap,
    ]),
];

function prefersDark() {
    try {
        const saved = localStorage.getItem(themeKey);
        if (saved) {
            return saved === 'dark';
        }
    } catch {
        // The current page can still switch themes if storage is blocked.
    }
    return matchMedia('(prefers-color-scheme: dark)').matches;
}

function iconButton({ icon, label, onClick, expanded, hasPopup }) {
    const image = coreIcons[icon]
        ? createElement('span', { dangerouslySetInnerHTML: { __html: coreIcons[icon] } })
        : createElement('svg', {
            viewBox: '0 0 24 24',
            width: 24,
            height: 24,
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.5,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
            'aria-hidden': true,
            focusable: false,
        }, createElement('path', { d: iconPaths[icon] }));

    return createElement(Tooltip, { text: label, placement: 'bottom', portal: false },
        createElement('button', {
            type: 'button',
            className: 'uma-icon-button',
            'aria-label': label,
            'aria-expanded': expanded,
            'aria-haspopup': hasPopup,
            onClick,
        }, image));
}

function addFullScreen(host, workspace, view) {
    const dialog = document.createElement('dialog');
    if (typeof dialog.showModal !== 'function') {
        return () => {};
    }

    dialog.className = 'uma-full-screen';
    dialog.setAttribute('aria-label', __('Additional CSS', 'uplink-modern-additional-css'));

    const notice = document.createElement('div');
    notice.className = 'uma-modal-notice';
    notice.setAttribute('role', 'alert');
    view.dom.before(notice);

    const open = document.createElement('div');
    open.className = 'uma-expand-control';
    const close = document.createElement('div');
    host.prepend(open);
    dialog.append(close);
    host.append(dialog);

    const openRoot = createRoot(open);
    const closeRoot = createRoot(close);
    openRoot.render(iconButton({
        icon: 'expand',
        label: __('Full screen', 'uplink-modern-additional-css'),
        hasPopup: 'dialog',
        onClick: () => {
            dialog.append(workspace);
            dialog.showModal();
            view.focus();
            view.requestMeasure();
        },
    }));
    closeRoot.render(iconButton({
        icon: 'close',
        label: __('Exit full screen', 'uplink-modern-additional-css'),
        onClick: () => dialog.close(),
    }));
    dialog.addEventListener('close', () => {
        if (!host.isConnected || dialog.open) {
            return;
        }

        open.after(workspace);
        view.requestMeasure();
    });

    return () => {
        openRoot.unmount();
        closeRoot.unmount();
    };
}

function addSiteWideControls(host, workspace, view, theme) {
    host.classList.add('uma-site-wide');
    const tools = document.createElement('div');
    tools.className = 'uma-tools';
    workspace.prepend(tools);
    const root = createRoot(tools);
    let dark = host.classList.contains('uma-dark');

    function toggleSearch() {
        if (searchPanelOpen(view.state)) {
            closeSearchPanel(view);
        } else {
            openSearchPanel(view);
        }
    }

    function toggleTheme() {
        dark = !dark;
        view.dispatch({ effects: theme.reconfigure(dark ? darkEditorTheme : lightEditorTheme) });
        host.classList.toggle('uma-dark', dark);
        renderControls();
        try {
            localStorage.setItem(themeKey, dark ? 'dark' : 'light');
        } catch {
            // Keep the selection for this view even if storage is blocked.
        }
    }

    function renderControls() {
        const finding = searchPanelOpen(view.state);
        root.render(createElement(window.wp.element.Fragment, null, iconButton({
            icon: 'search',
            label: finding ? __('Close find and replace', 'uplink-modern-additional-css') : __('Find and replace', 'uplink-modern-additional-css'),
            expanded: finding,
            onClick: toggleSearch,
        }), iconButton({
            icon: dark ? 'sun' : 'moon',
            label: dark ? __('Switch to light mode', 'uplink-modern-additional-css') : __('Switch to dark mode', 'uplink-modern-additional-css'),
            onClick: toggleTheme,
        })));
    }

    renderControls();
    view.dispatch({
        effects: StateEffect.appendConfig.of(EditorView.updateListener.of((update) => {
            if (searchPanelOpen(update.startState) !== searchPanelOpen(update.state)) {
                renderControls();
            }
        })),
    });

    const destroyFullScreen = addFullScreen(host, workspace, view);
    return () => {
        root.unmount();
        destroyFullScreen();
    };
}

function observeValidation(field, view, validation, contentAttributes) {
    const panel = field.closest('.block-editor-global-styles-advanced-panel');
    if (!panel) {
        return () => {};
    }

    const modal = panel.querySelector('.uma-full-screen');
    const modalNotice = panel.querySelector('.uma-modal-notice');
    if (modalNotice) {
        modalNotice.id = `${field.id}--uma-full_error`;
    }

    let errorId = null;
    function sync() {
        const message = panel.querySelector('.components-notice.is-error .components-notice__content');
        if (message && !message.id) {
            message.id = `${field.id}--uma-error`;
        }

        const modalMessage = modal?.open ? message?.textContent ?? '' : '';
        if (modalNotice && modalNotice.textContent !== modalMessage) {
            modalNotice.textContent = modalMessage;
        }

        const nextId = modalMessage && modalNotice ? modalNotice.id : message?.id ?? null;
        if (errorId !== nextId) {
            errorId = nextId;
            view.dispatch({ effects: validation.reconfigure(contentAttributes(errorId)) });
        }
    }

    const observer = new MutationObserver(sync);
    observer.observe(panel, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
    sync();
    return () => observer.disconnect();
}

function enhance(field, siteWide) {
    const label = field.labels?.[0];
    const host = document.createElement('div');
    host.className = 'uma-editor';
    const workspace = document.createElement('div');
    workspace.className = 'uma-workspace';
    host.append(workspace);
    host.classList.toggle('uma-block-editor', !siteWide);
    const dark = siteWide && prefersDark();
    host.classList.toggle('uma-dark', dark);
    const theme = new Compartment();
    const language = siteWide ? cssLanguage : cssLanguage.configure({ top: 'Styles' });
    const description = field.getAttribute('aria-describedby');
    const accessibleName = label?.id
        ? { 'aria-labelledby': label.id }
        : { 'aria-label': label?.textContent.trim() || __('Additional CSS', 'uplink-modern-additional-css') };

    const validation = new Compartment();
    const contentAttributes = (errorId) => {
        const descriptions = [description, errorId].filter(Boolean).join(' ');
        return EditorView.contentAttributes.of({
            ...accessibleName,
            ...(descriptions ? { 'aria-describedby': descriptions } : {}),
            ...(errorId ? { 'aria-invalid': 'true' } : {}),
            spellcheck: 'false',
        });
    };

    // CodeMirror focuses Find as soon as its panel mounts.
    workspace.addEventListener('focus', (event) => {
        if (event.target.matches?.('.cm-search input.cm-textfield')) {
            configureSearchInput(event.target);
        }
    }, true);
    const view = new EditorView({
        doc: field.value,
        parent: workspace,
        extensions: [
            editorSetup,
            accessibleFolding,
            theme.of(dark ? darkEditorTheme : lightEditorTheme),
            language,
            language.data.of({ autocomplete: completeCss }),
            language.data.of({ autocomplete: completeFunctionSnippet }),
            acceptCssCompletionWithTab,
            expandCalc,
            EditorView.lineWrapping,
            validation.of(contentAttributes(null)),
            siteWide ? [] : blockCompletionLayout,
            EditorView.updateListener.of((update) => {
                if (!searchPanelOpen(update.startState) && searchPanelOpen(update.state)) {
                    configureSearchPanel(update.view);
                }
                if (!update.docChanged || !field.isConnected ||
                    update.transactions.every((transaction) => transaction.annotation(fromWordPress))) {
                    return;
                }

                // Use the native setter so React detects the input event as a change.
                setValue.call(field, update.state.doc.toString());
                field.dispatchEvent(new Event('input', { bubbles: true }));
            }),
            EditorView.domEventHandlers({
                blur: () => {
                    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
                },
            }),
        ],
    });

    const destroyControls = siteWide
        ? addSiteWideControls(host, workspace, view, theme)
        : addFullScreen(host, workspace, view);

    const focusEditor = (event) => {
        event.preventDefault();
        view.focus();
    };
    label?.addEventListener('click', focusEditor);
    const hadFocus = document.activeElement === field;
    field.after(host);
    field.classList.add('uma-native-field');
    const stopValidationObserver = observeValidation(field, view, validation, contentAttributes);
    if (hadFocus) {
        view.focus();
    }

    // React updates defaultValue when a core action changes the controlled field.
    const observer = new MutationObserver(() => {
        if (!field.isConnected || field.value === view.state.doc.toString()) {
            return;
        }
        view.dispatch({
            changes: { from: 0, to: view.state.doc.length, insert: field.value },
            annotations: [fromWordPress.of(true), Transaction.addToHistory.of(false)],
        });
    });
    observer.observe(field, { childList: true, characterData: true, subtree: true });

    return () => {
        observer.disconnect();
        stopValidationObserver();
        label?.removeEventListener('click', focusEditor);
        destroyControls?.();
        view.destroy();
        host.remove();
        field.classList.remove('uma-native-field');
    };
}

const blockEditorStore = 'core/block-editor';
const selectedBlockId = () => window.wp.data.select(blockEditorStore)?.getSelectedBlockClientId();
let blockId = selectedBlockId();

function reconcile() {
    const liveFields = new Map();
    for (const field of document.querySelectorAll(selector)) {
        if (field.disabled || field.readOnly) {
            continue;
        }

        const scope = fieldScope(field);
        if (scope) {
            const identity = scope === 'block-instance' ? `${scope}:${blockId}` : scope;
            liveFields.set(field, { scope, identity });
        }
    }

    for (const [field, editor] of editors) {
        if (liveFields.get(field)?.identity !== editor.identity) {
            editor.destroy();
            editors.delete(field);
        }
    }

    for (const [field, { scope, identity }] of liveFields) {
        if (!editors.has(field)) {
            editors.set(field, { identity, destroy: enhance(field, scope === 'site-wide') });
        }
    }
}

const observer = new MutationObserver((records) => {
    if (records.some((record) => !record.target.closest?.('.uma-editor'))) {
        reconcile();
    }
});
observer.observe(document.body, { childList: true, subtree: true });
window.wp.data.subscribe(() => {
    const nextBlockId = selectedBlockId();
    if (nextBlockId !== blockId) {
        blockId = nextBlockId;
        requestAnimationFrame(reconcile);
    }
}, blockEditorStore);
reconcile();
