export function formatLatexForCanvas(latex: string): string {
	let s = latex.replace(/\$/g, '');

	// Repeat so nested fractions and roots resolve from the inside out
	let prev = '';
	while (prev !== s) {
		prev = s;
		s = s
			.replace(/\\[dt]?frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
			.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
	}

	return s
		.replace(/\\left|\\right/g, '')
		.replace(/\\(sin|cos|tan|sec|csc|cot)/g, '$1')
		.replace(/\\pi/g, 'π')
		.replace(/\\theta/g, 'θ')
		.replace(/\\cdot/g, '·')
		.replace(/\\times/g, '×')
		.replace(/\^\{?\\circ\}?/g, '°')
		.replace(/\^\{?2\}?/g, '²')
		.replace(/\\,|\\ /g, ' ')
		.replace(/\(([^()+\-*/ ]+)\)/g, '$1')   // drop parens around simple terms: (π)/(6) -> π/6
		.replace(/[{}]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}
