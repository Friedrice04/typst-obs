import { Plugin, MarkdownPostProcessorContext } from 'obsidian';
import { typstToLatex } from './converter';

export default class TypstMathPlugin extends Plugin {

    async onload() {
        this.registerMarkdownPostProcessor((element, context) => {
            this.processMathBlocks(element, context);
        });
    }

    processMathBlocks(element: HTMLElement, context: MarkdownPostProcessorContext) {
        const sectionInfo = context.getSectionInfo(element);
        if (!sectionInfo) return;

        const allLines = sectionInfo.text.split('\n');
        const sectionLines = allLines.slice(sectionInfo.lineStart, sectionInfo.lineEnd + 1);
        const rawSectionText = sectionLines.join('\n');

        // 1. Selector: Grab Block AND Inline
        const domBlocks = Array.from(element.querySelectorAll('.math-block, .math-inline'));
        
        if (domBlocks.length === 0) return;

        // 2. Regex: Match $$...$$ AND $...$
        // Group 1: Block, Group 2: Inline
        const regex = /\$\$([\s\S]*?)\$\$|(?<!\$)\$(?!\$)(.*?)(?<!\$)\$(?!\$)/g;
        
        const sourceMatches: string[] = [];
        let match;
        while ((match = regex.exec(rawSectionText)) !== null) {
            sourceMatches.push(match[1] || match[2]);
        }

        // Safety check to prevent replacing wrong blocks
        if (domBlocks.length !== sourceMatches.length) return;

        domBlocks.forEach((domEl, index) => {
            const rawTypst = sourceMatches[index];
            const isBlock = domEl.classList.contains('math-block');

            // --- Hybrid Check ---
            // If it looks like LaTeX commands, skip it
            if (/\\[a-zA-Z]/.test(rawTypst)) return;

            const latex = typstToLatex(rawTypst);
            if (latex.trim() === rawTypst.trim()) return;

            const win = window as any;
            if (win.MathJax) {
                // 3. Render
                win.MathJax.tex2chtmlPromise(latex, { display: isBlock })
                    .then((node: HTMLElement) => {
                        // --- ANTI-DISAPPEARING FIX ---
                        // Only clear the element if we successfully got a node back
                        if (node) {
                            domEl.innerHTML = '';
                            domEl.appendChild(node);
                            
                            if (win.MathJax.startup && win.MathJax.startup.document) {
                                win.MathJax.startup.document.clear();
                                win.MathJax.startup.document.updateDocument();
                            }
                        }
                    })
                    .catch((err: any) => {
                        console.error("Typst conversion error:", err);
                        // Do NOT clear domEl here. Leave the original text so it's visible.
                        // domEl.textContent = "Typst Error"; 
                    });
            } else {
                // If MathJax isn't ready, leave the text alone (don't clear it)
            }
        });
    }
}
