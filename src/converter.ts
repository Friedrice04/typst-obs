export function typstToLatex(input: string): string {
    let output = input.trim();

    // 0. Handle Quotes (Text Mode) - "hello" -> \text{hello}
    output = output.replace(/"([^"]*)"/g, "\\text{$1}");

    // 1. Structure Handlers
    output = convertMatrices(output);
    output = convertCalls(output);
    output = convertFractions(output);

    // 2. Fonts (Includes AA -> \mathbb{A})
    output = convertFonts(output);

    // 3. Symbols & Spacers
    output = applySymbolMapping(output);

    return output;
}

function convertFonts(text: string): string {
    // 1. Blackboard Bold Shortcuts (AA, BB, RR)
    // Matches repeated uppercase letters not surrounded by other letters
    text = text.replace(/(?<![A-Z])([A-Z])\1(?![A-Z])/g, "\\mathbb{$1}");

    // 2. Standard Font Functions
    const fontMap: { [key: string]: string } = {
        "bold": "\\boldsymbol", "italic": "\\mathit", "upright": "\\mathrm",
        "cal": "\\mathcal", "frak": "\\mathfrak", "mono": "\\mathtt",
        "sans": "\\mathsf", "bb": "\\mathbb"
    };
    for (const [func, latex] of Object.entries(fontMap)) {
        let searchIdx = 0;
        while (true) {
            const idx = text.indexOf(func + "(", searchIdx);
            if (idx === -1) break;
            if (idx > 0 && /[a-zA-Z0-9]/.test(text[idx - 1])) { searchIdx = idx + 1; continue; }
            const [endIdx, content] = scanGroup(text, idx + func.length);
            if (endIdx === -1) { searchIdx = idx + 1; continue; }
            const replacement = `${latex}{${content}}`;
            text = text.substring(0, idx) + replacement + text.substring(endIdx);
            searchIdx = idx + replacement.length;
        }
    }
    return text;
}

function convertMatrices(text: string): string {
    const validPrefixes = ["mat", "vec"];
    for (const prefix of validPrefixes) {
        let searchIdx = 0;
        while (true) {
            const idx = text.indexOf(prefix + "(", searchIdx);
            if (idx === -1) break;
            const [endIdx, content] = scanGroup(text, idx + prefix.length);
            if (endIdx === -1) { searchIdx = idx + 1; continue; }
            let latex = "";
            if (prefix === "mat") {
                const rows = content.split(';');
                const latexRows = rows.map(row => row.split(',').map(c => c.trim()).join(' & '));
                latex = `\\begin{pmatrix} ${latexRows.join(' \\\\ ')} \\end{pmatrix}`;
            } else {
                const rows = content.split(',');
                const latexRows = rows.map(r => r.trim());
                latex = `\\begin{pmatrix} ${latexRows.join(' \\\\ ')} \\end{pmatrix}`;
            }
            text = text.substring(0, idx) + latex + text.substring(endIdx);
            searchIdx = idx + latex.length; 
        }
    }
    return text;
}

function convertCalls(text: string): string {
    const callMap: { [key: string]: [string, string] } = {
        "hat": ["\\hat{", "}"], "bar": ["\\bar{", "}"], "dot": ["\\dot{", "}"],
        "ddot": ["\\ddot{", "}"], "dddot": ["\\dddot{", "}"], "tilde": ["\\tilde{", "}"],
        "arrow": ["\\vec{", "}"], "vec": ["\\mathbf{", "}"], 
        "underline": ["\\underline{", "}"], "overline": ["\\overline{", "}"],
        "abs": ["|", "|"], "norm": ["\\|", "\\|"],
        "floor": ["\\lfloor ", " \\rfloor"], "ceil": ["\\lceil ", " \\rceil"],
        "sqrt": ["\\sqrt{", "}"]
    };
    for (const [funcName, [prefix, suffix]] of Object.entries(callMap)) {
        let searchIdx = 0;
        while (true) {
            const idx = text.indexOf(funcName + "(", searchIdx);
            if (idx === -1) break;
            if (idx > 0 && /[a-zA-Z0-9]/.test(text[idx - 1])) { searchIdx = idx + 1; continue; }
            const [endIdx, content] = scanGroup(text, idx + funcName.length);
            if (endIdx === -1) { searchIdx = idx + 1; continue; }
            const replacement = `${prefix}${content}${suffix}`;
            text = text.substring(0, idx) + replacement + text.substring(endIdx);
            searchIdx = idx + replacement.length;
        }
    }
    return text;
}

function convertFractions(text: string): string {
    let hasSlash = true;
    while (hasSlash) {
        const index = text.indexOf('/');
        if (index === -1) break;
        const [numerStart, numerContent] = scanLeft(text, index);
        const [denomEnd, denomContent] = scanRight(text, index);
        let cleanNumer = numerContent;
        let cleanDenom = denomContent;
        if (cleanNumer.startsWith('(') && cleanDenom.endsWith(')')) {
            cleanNumer = cleanNumer.substring(1);
            cleanDenom = cleanDenom.substring(0, cleanDenom.length - 1);
        } else {
            cleanNumer = stripOuterParens(cleanNumer);
            cleanDenom = stripOuterParens(cleanDenom);
        }
        const newFraction = `\\frac{${cleanNumer}}{${cleanDenom}}`;
        text = text.substring(0, numerStart) + newFraction + text.substring(denomEnd);
    }
    return text;
}

function scanGroup(text: string, openIdx: number): [number, string] {
    let balance = 1;
    let i = openIdx + 1;
    while (i < text.length) {
        if (text[i] === '(') balance++;
        else if (text[i] === ')') balance--;
        if (balance === 0) return [i + 1, text.substring(openIdx + 1, i)];
        i++;
    }
    return [-1, ""];
}

function scanLeft(text: string, slashIndex: number): [number, string] {
    let i = slashIndex - 1;
    let balance = 0;
    while (i >= 0 && text[i] === ' ') i--; 
    const endIdx = i + 1;
    while (i >= 0) {
        const char = text[i];
        if (char === ')') balance++;
        else if (char === '(') balance--;
        else if (char === '}') balance++;
        else if (char === '{') balance--;
        if (balance === 0) {
            if (char === ' ') break;
            if (['+', '-', '=', '<', '>', ',', ';'].includes(char)) break;
        }
        if (balance < 0) break; 
        i--;
    }
    const startIdx = i < 0 ? 0 : (balance < 0 ? i : i + 1);
    return [startIdx, text.substring(startIdx, endIdx)];
}

function scanRight(text: string, slashIndex: number): [number, string] {
    let i = slashIndex + 1;
    let balance = 0;
    while (i < text.length && text[i] === ' ') i++;
    const startIdx = i;
    while (i < text.length) {
        const char = text[i];
        if (char === '(') balance++;
        else if (char === ')') balance--;
        else if (char === '{') balance++;
        else if (char === '}') balance--;
        if (balance === 0) {
            if (char === ' ') break;
            if (['+', '-', '=', '<', '>', ',', ';'].includes(char)) break;
        }
        if (balance < 0) { i++; break; }
        i++;
    }
    return [i, text.substring(startIdx, i)];
}

function stripOuterParens(str: string): string {
    str = str.trim();
    if (str.startsWith('(') && str.endsWith(')')) return str.substring(1, str.length - 1);
    return str;
}

function applySymbolMapping(input: string): string {
    let output = input;

    // --- GROUP 1: WORDS (Require Word Boundaries \b) ---
    // Includes Greek letters, logic words, AND YOUR NEW SPACERS
    const modifiers: { [key: string]: string } = {
        // --- Spacers (Added by Request) ---
        "thin": "\\,",
        "med": "\\>",
        "thick": "\\;",
        "quad": "\\quad",
        "wide": "\\qquad",
        "alpha": "\\alpha",
		// --- Greek Letters (Lowercase) ---
        "beta": "\\beta",
        "chi": "\\chi",
        "delta": "\\delta",
        "ell": "\\ell",
        "epsilon": "\\varepsilon",
        "epsilon.alt": "\\epsilon",
        "eta": "\\eta",
        "gamma": "\\gamma",
        "iota": "\\iota",
        "kappa": "\\kappa",
        "lambda": "\\lambda",
        "mu": "\\mu",
        "nu": "\\nu",
        "omega": "\\omega",
        "omicron": "\\omicron",
        "phi": "\\varphi",
        "phi.alt": "\\phi",
        "pi": "\\pi",
        "pi.alt": "\\varpi",
        "psi": "\\psi",
        "rho": "\\rho",
        "rho.alt": "\\varrho",
        "sigma": "\\sigma",
        "sigma.alt": "\\varsigma",
        "tau": "\\tau",
        "theta": "\\theta",
        "theta.alt": "\\vartheta",
        "upsilon": "\\upsilon",
        "xi": "\\xi",
            
        "zeta": "\\zeta",  // --- Greek Letters (Uppercase) ---
            
        "Delta": "\\Delta",
        "Gamma": "\\Gamma",
        "Lambda": "\\Lambda",
        "Omega": "\\Omega",
        "Phi": "\\Phi",
        "Pi": "\\Pi",
        "Psi": "\\Psi",
        "Sigma": "\\Sigma",
        "Theta": "\\Theta",
        "Upsilon": "\\Upsilon",
            
        "Xi": "\\Xi",  // --- Arrows ---
            
        "arrow.b": "\\downarrow",
        "arrow.b.double": "\\Downarrow",
        "arrow.bl": "\\swarrow",
        "arrow.br": "\\searrow",
        "arrow.l": "\\leftarrow",
        "arrow.l.double": "\\Leftarrow",
        "arrow.l.double.long": "\\Longleftarrow",
        "arrow.l.hook": "\\hookleftarrow",
        "arrow.l.long": "\\longleftarrow",
        "arrow.l.r": "\\leftrightarrow",
        "arrow.l.r.double": "\\Leftrightarrow",
        "arrow.l.r.double.long": "\\Longleftrightarrow",
        "arrow.l.r.long": "\\longleftrightarrow",
        "arrow.r": "\\rightarrow",
        "arrow.r.bar": "\\mapsto",
        "arrow.r.double": "\\Rightarrow",
        "arrow.r.double.long": "\\Longrightarrow",
        "arrow.r.hook": "\\hookrightarrow",
        "arrow.r.long": "\\longrightarrow",
        "arrow.r.long.bar": "\\longmapsto",
        "arrow.r.squiggly": "\\leadsto",
        "arrow.r.twohead": "\\twoheadrightarrow",
        "arrow.t": "\\uparrow",
        "arrow.t.b": "\\updownarrow",
        "arrow.t.b.double": "\\Updownarrow",
        "arrow.t.double": "\\Uparrow",
        "arrow.tl": "\\nwarrow",
        "arrow.tr": "\\nearrow",
        "arrows.ll": "\\leftleftarrows",
        "arrows.rr": "\\rightrightarrows",
        "harpoon.lb": "\\leftharpoondown",
        "harpoon.lt": "\\leftharpoonup",
        "harpoon.rb": "\\rightharpoondown",
        "harpoon.rt": "\\rightharpoonup",
            
        "harpoons.rtlb": "\\rightleftharpoons",  // --- Operators & Relations ---
            
        "approx": "\\approx",
        "approx.eq": "\\approxeq",
        "ast": "\\ast",
        "bullet": "\\bullet",
        "circle.small": "\\circ",
        "divides": "\\mid",
        "divides.not": "\\nmid",
        "dot.c": "\\cdot",
        "dot.op": "\\cdot",
        "equiv": "\\equiv",
        "gt.double": "\\gg",
        "gt.eq": "\\geq",
        "gt.eq.not": "\\ngeq",
        "gt.eq.slant": "\\geqslant",
        "lt.double": "\\ll",
        "lt.eq": "\\leq",
        "lt.eq.not": "\\nleq",
        "lt.eq.slant": "\\leqslant",
        "minus.plus": "\\mp",
        "parallel": "\\parallel",
        "parallel.not": "\\nparallel",
        "perp": "\\perp",
        "plus.dot": "\\dotplus",
        "plus.minus": "\\pm",
        "prec.eq": "\\preceq",
        "succ.eq": "\\succeq",
        "tilde": "\\sim",
        "tilde.eq": "\\simeq",
        "tilde.equiv": "\\cong",
        "tilde.nequiv": "\\ncong",
        "tilde.not": "\\nsim",
            
        "times": "\\times",  // --- Logic & Sets ---
            
        "and": "\\land",
        "and.big": "\\bigwedge",
        "empty": "\\emptyset",
        "exists": "\\exists",
        "exists.not": "\\nexists",
        "forall": "\\forall",
        "in": "\\in",
        "in.not": "\\notin",
        "in.rev": "\\ni",
        "inter": "\\cap",
        "inter.big": "\\bigcap",
        "inter.double": "\\Cap",
        "inter.sq": "\\sqcap",
        "join": "\\Join",
        "not": "\\neg",
        "or": "\\lor",
        "or.big": "\\bigvee",
        "subset": "\\subset",
        "subset.eq": "\\subseteq",
        "subset.eq.sq": "\\sqsubseteq",
        "subset.neq": "\\subsetneq",
        "supset": "\\supset",
        "supset.eq": "\\supseteq",
        "supset.eq.sq": "\\sqsupseteq",
        "supset.neq": "\\supsetneq",
        "union": "\\cup",
        "union.big": "\\bigcup",
        "union.double": "\\Cup",
        "union.plus.big": "\\biguplus",
        "union.sq": "\\sqcup",
        "union.sq.big": "\\bigsqcup",
            
        "without": "\\setminus",  // --- Calculus & Functions ---
            
        "arccos": "\\arccos",
        "arcsin": "\\arcsin",
        "arctan": "\\arctan",
        "cos": "\\cos",
        "cosh": "\\cosh",
        "cot": "\\cot",
        "csc": "\\csc",
        "deg": "\\deg",
        "det": "\\det",
        "dif": "\\mathrm{d}",
        "diff": "\\partial",
        "dim": "\\dim",
        "gcd": "\\gcd",
        "hom": "\\hom",
        "inf": "\\inf",
        "integral": "\\int",
        "integral.cont": "\\oint",
        "integral.double": "\\iint",
        "integral.surf": "\\oiint",
        "integral.triple": "\\iiint",
        "integral.vol": "\\oiiint",
        "ker": "\\ker",
        "lim": "\\lim",
        "ln": "\\ln",
        "log": "\\log",
        "max": "\\max",
        "min": "\\min",
        "nabla": "\\nabla",
        "product": "\\prod",
        "product.co": "\\coprod",
        "sec": "\\sec",
        "sin": "\\sin",
        "sinh": "\\sinh",
        "sum": "\\sum",
        "sup": "\\sup",
        "tan": "\\tan",
            
        "tanh": "\\tanh",  // --- Symbols & Geometry ---
            
        "alef": "\\aleph",
        "angle": "\\angle",
        "angle.arc": "\\measuredangle",
        "bottom": "\\bot",
        "checkmark": "\\checkmark",
        "circle.big": "\\bigcirc",
        "dagger": "\\dagger",
        "dagger.double": "\\ddagger",
        "diameter": "\\varnothing",
        "dotless.i": "\\imath",
        "dotless.j": "\\jmath",
        "frown": "\\frown",
        "infinity": "\\infty",
        "models": "\\models",
        "nothing": "\\varnothing",
        "oo": "\\infty",
        "planck": "\\hbar",
        "smile": "\\smile",
        "star": "\\star",
        "suit.spade": "\\spadesuit",
        "tack.l": "\\dashv",
        "tack.r": "\\vdash",
        "top": "\\top",
        "triangle": "\\triangle",
        "triangle.b": "\\bigtriangledown",
        "triangle.b.small": "\\triangledown",
        "triangle.l": "\\lhd",
        "triangle.l.small": "\\triangleleft",
        "triangle.r": "\\rhd",
        "triangle.r.small": "\\triangleright",
        "triangle.t": "\\triangle",
            
        "wreath": "\\wr",  // --- Delimiters ---
            
        "brace.l": "\\lbrace",
        "brace.r": "\\rbrace",
        "bracket.l": "\\lbrack",
        "bracket.r": "\\rbrack",
        "chevron.l": "\\langle",
            
        "chevron.r": "\\rangle",  // --- Specialized Math & Misc ---
            
        "\\$": "\\$",
        "copyright": "\\copyright",
        "dot.o": "\\odot",
        "dot.o.big": "\\bigodot",
        "minus.o": "\\ominus",
        "pilcrow": "\\P",
        "pound": "\\pounds",
        "section": "\\S",
        "slash.o": "\\oslash",
        "times.div": "\\divideontimes",
        "times.l": "\\ltimes",
        "times.o": "\\otimes",
        "times.o.big": "\\bigotimes",
        "times.r": "\\rtimes",
        "times.three.l": "\\leftthreetimes",
        "times.three.r": "\\rightthreetimes",
        "xor.big": "\\bigoplus",
        "yen": "\\yen"
    };
    // --- GROUP 2: SYMBOLS (NO Word Boundaries) ---

    const symbols: { [key: string]: string } = {
        "<==>": "\\Longleftrightarrow", "==>": "\\Longrightarrow",
        "<==": "\\Longleftarrow", "<-->": "\\longleftrightarrow",
        "-->": "\\longrightarrow", "<--": "\\longleftarrow",
        "<=>": "\\Leftrightarrow", "|->": "\\mapsto",
        "->>": "\\twoheadrightarrow", "~>": "\\leadsto",
        "**": "\\ast", "***": "\\cdots", "!= ": "\\neq",
        "<=": "\\leq", ">=": "\\geq", "<<": "\\ll", ">>": "\\gg",
        "+-": "\\pm", "-+": "\\mp", "=>": "\\Rightarrow",
        "->": "\\rightarrow", "<-": "\\leftarrow",
        "<->": "\\leftrightarrow", "~": "\\sim", "~~": "\\approx"
    };

    // PROCESS WORDS (Sorted by length)
    const modKeys = Object.keys(modifiers).sort((a, b) => b.length - a.length);
    for (const key of modKeys) {
        const replacement = modifiers[key];
        const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        
        if (key.startsWith("\\")) {
             output = output.replace(new RegExp(`${escapedKey}`, 'g'), replacement);
        } else if (/^[a-zA-Z0-9]+$/.test(key)) {
            // Words use \b
            output = output.replace(new RegExp(`\\b${escapedKey}\\b`, 'g'), replacement);
        } else {
            // "in.not" uses \b at start only
            output = output.replace(new RegExp(`\\b${escapedKey}`, 'g'), replacement);
        }
    }

    // PROCESS SYMBOLS (Sorted by length)
    const symKeys = Object.keys(symbols).sort((a, b) => b.length - a.length);
    for (const key of symKeys) {
        const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        output = output.replace(new RegExp(escapedKey, 'g'), symbols[key]);
    }

    return output;
}
