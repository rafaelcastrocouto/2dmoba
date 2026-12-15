import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { basicSetup } from 'codemirror';
import { Compartment, EditorState, Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { indentWithTab, redo, redoDepth, undo, undoDepth } from '@codemirror/commands';
import { defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { oneDark } from '@codemirror/theme-one-dark';
import { getFileExtension } from './projectZipStore';

export interface CodeMirrorHandle {
  undo: () => boolean;
  redo: () => boolean;
  focus: () => void;
}

interface CodeMirrorPanelProps {
  filePath: string;
  content: string;
  zoom: number;
  wordWrap: boolean;
  cacheResetNonce: number;
  onContentChange: (filePath: string, nextContent: string) => void;
  onCursorChange?: (pos: { line: number; col: number }) => void;
  onHistoryChange?: (status: { canUndo: boolean; canRedo: boolean }) => void;
}

function getLanguageExtension(path: string): Extension {
  const ext = getFileExtension(path);
  switch (ext) {
    case 'ts':
      return javascript({ typescript: true, jsx: false });
    case 'tsx':
      return javascript({ typescript: true, jsx: true });
    case 'jsx':
      return javascript({ typescript: false, jsx: true });
    case 'js':
    case 'mjs':
    case 'cjs':
      return javascript({ typescript: false, jsx: false });
    case 'json':
      return json();
    case 'css':
      return css();
    case 'html':
    case 'htm':
      return html();
    case 'md':
      return markdown();
    default:
      return [];
  }
}

function getDocumentUiTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.dataset.uiTheme === 'light' ? 'light' : 'dark';
}

function createSyntaxExtension(uiTheme: 'light' | 'dark'): Extension {
  return uiTheme === 'light'
    ? syntaxHighlighting(defaultHighlightStyle)
    : oneDark;
}

function createZoomTheme(zoom: number, uiTheme: 'light' | 'dark'): Extension {
  const fontSizePx = Math.max(10, Math.min(24, Math.round(12.5 * zoom)));
  const isLight = uiTheme === 'light';
  return EditorView.theme(
    {
      '&': {
        height: '100%',
        fontSize: `${fontSizePx}px`,
        backgroundColor: isLight ? '#fcf7eb' : '#130e17',
        color: isLight ? '#2b1d12' : '#abb2bf',
      },
      '.cm-scroller': {
        overflow: 'auto',
        fontFamily:
          'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
        lineHeight: '1.5',
      },
      '.cm-content': {
        caretColor: isLight ? '#7a4208' : '#ffe9b3',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: isLight ? '#7a4208' : '#ffe9b3',
      },
      '.cm-gutters': {
        backgroundColor: isLight ? '#efe3c8' : '#19121f',
        color: isLight ? '#6b533b' : '#8f7d68',
        borderRight: isLight ? '1px solid #b49368' : '1px solid #3b2d22',
      },
      '.cm-activeLineGutter': {
        backgroundColor: isLight ? '#e4d0a6' : '#261c2f',
        color: isLight ? '#24160c' : '#ffe9b3',
      },
      '.cm-activeLine': {
        backgroundColor: isLight ? 'rgba(180, 105, 20, 0.09)' : 'rgba(230, 184, 95, 0.06)',
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
        backgroundColor: isLight ? 'rgba(217, 119, 6, 0.22)' : 'rgba(230, 184, 95, 0.22)',
      },
    },
    { dark: !isLight }
  );
}

export const CodeMirrorPanel = forwardRef<CodeMirrorHandle, CodeMirrorPanelProps>(
  (
    {
      filePath,
      content,
      zoom,
      wordWrap,
      cacheResetNonce,
      onContentChange,
      onCursorChange,
      onHistoryChange,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<EditorView | null>(null);
    const stateCacheRef = useRef<Map<string, EditorState>>(new Map());
    const activePathRef = useRef<string>(filePath);
    const lastContentRef = useRef<string>(content);

    const languageCompartment = useRef(new Compartment());
    const syntaxCompartment = useRef(new Compartment());
    const themeCompartment = useRef(new Compartment());
    const wrapCompartment = useRef(new Compartment());

    const callbacksRef = useRef({
      onContentChange,
      onCursorChange,
      onHistoryChange,
    });
    callbacksRef.current = {
      onContentChange,
      onCursorChange,
      onHistoryChange,
    };

    const emitMetrics = (state: EditorState) => {
      const head = state.selection.main.head;
      const lineObj = state.doc.lineAt(head);
      callbacksRef.current.onCursorChange?.({
        line: lineObj.number,
        col: head - lineObj.from + 1,
      });
      callbacksRef.current.onHistoryChange?.({
        canUndo: undoDepth(state) > 0,
        canRedo: redoDepth(state) > 0,
      });
    };

    const buildEditorState = (targetPath: string, docText: string): EditorState => {
      const uiTheme = getDocumentUiTheme();
      return EditorState.create({
        doc: docText,
        extensions: [
          basicSetup,
          keymap.of([indentWithTab]),
          languageCompartment.current.of(getLanguageExtension(targetPath)),
          syntaxCompartment.current.of(createSyntaxExtension(uiTheme)),
          themeCompartment.current.of(createZoomTheme(zoom, uiTheme)),
          wrapCompartment.current.of(wordWrap ? EditorView.lineWrapping : []),
          EditorView.updateListener.of((update) => {
            const currentPath = activePathRef.current;
            if (update.docChanged) {
              const nextDoc = update.state.doc.toString();
              lastContentRef.current = nextDoc;
              callbacksRef.current.onContentChange(currentPath, nextDoc);
            }
            if (update.docChanged || update.selectionSet) {
              emitMetrics(update.state);
            }
          }),
        ],
      });
    };

    useImperativeHandle(ref, () => ({
      undo: () => {
        const view = viewRef.current;
        if (!view) return false;
        const ok = undo(view);
        emitMetrics(view.state);
        return ok;
      },
      redo: () => {
        const view = viewRef.current;
        if (!view) return false;
        const ok = redo(view);
        emitMetrics(view.state);
        return ok;
      },
      focus: () => {
        viewRef.current?.focus();
      },
    }));

    // Mount initial CodeMirror EditorView
    useEffect(() => {
      const host = containerRef.current;
      if (!host) return;

      const initialState = buildEditorState(filePath, content);
      stateCacheRef.current.set(filePath, initialState);
      activePathRef.current = filePath;
      lastContentRef.current = content;

      const view = new EditorView({
        state: initialState,
        parent: host,
      });
      viewRef.current = view;
      emitMetrics(initialState);

      return () => {
        view.destroy();
        viewRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Clear cached editor states when project zip reloads or resets globally
    useEffect(() => {
      stateCacheRef.current.clear();
      const view = viewRef.current;
      if (!view) return;
      const fresh = buildEditorState(filePath, content);
      stateCacheRef.current.set(filePath, fresh);
      activePathRef.current = filePath;
      lastContentRef.current = content;
      view.setState(fresh);
      emitMetrics(fresh);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cacheResetNonce]);

    // Switch active tab / external file update (revert, sync map JSON, rename)
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;

      const prevPath = activePathRef.current;
      if (prevPath !== filePath) {
        stateCacheRef.current.set(prevPath, view.state);
        activePathRef.current = filePath;
        const cached = stateCacheRef.current.get(filePath);
        const nextState =
          cached && cached.doc.toString() === content
            ? cached
            : buildEditorState(filePath, content);
        stateCacheRef.current.set(filePath, nextState);
        lastContentRef.current = content;
        view.setState(nextState);
        const uiTheme = getDocumentUiTheme();
        view.dispatch({
          effects: [
            languageCompartment.current.reconfigure(getLanguageExtension(filePath)),
            syntaxCompartment.current.reconfigure(createSyntaxExtension(uiTheme)),
            themeCompartment.current.reconfigure(createZoomTheme(zoom, uiTheme)),
            wrapCompartment.current.reconfigure(wordWrap ? EditorView.lineWrapping : []),
          ],
        });
        emitMetrics(view.state);
        return;
      }

      // Same path: check if external update happened (e.g., Revert File or Sync Map)
      const liveText = view.state.doc.toString();
      if (content !== liveText && content !== lastContentRef.current) {
        const fresh = buildEditorState(filePath, content);
        stateCacheRef.current.set(filePath, fresh);
        lastContentRef.current = content;
        view.setState(fresh);
        emitMetrics(fresh);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filePath, content]);

    // Reconfigure theme zoom & line wrapping dynamically without resetting undo history
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const uiTheme = getDocumentUiTheme();
      view.dispatch({
        effects: [
          syntaxCompartment.current.reconfigure(createSyntaxExtension(uiTheme)),
          themeCompartment.current.reconfigure(createZoomTheme(zoom, uiTheme)),
          wrapCompartment.current.reconfigure(wordWrap ? EditorView.lineWrapping : []),
        ],
      });
    }, [zoom, wordWrap]);

    // Sync CodeMirror theme immediately when the app switches between Light and Dark Mode
    useEffect(() => {
      if (typeof MutationObserver === 'undefined') return;
      const observer = new MutationObserver(() => {
        const view = viewRef.current;
        if (!view) return;
        const uiTheme = getDocumentUiTheme();
        view.dispatch({
          effects: [
            syntaxCompartment.current.reconfigure(createSyntaxExtension(uiTheme)),
            themeCompartment.current.reconfigure(createZoomTheme(zoom, uiTheme)),
          ],
        });
      });
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-ui-theme'],
      });
      return () => observer.disconnect();
    }, [zoom]);

    return (
      <div
        ref={containerRef}
        data-testid="codemirror-editor"
        className="w-full h-full min-h-0 overflow-hidden bg-[var(--ui-stage-bg)]"
      />
    );
  }
);

CodeMirrorPanel.displayName = 'CodeMirrorPanel';
