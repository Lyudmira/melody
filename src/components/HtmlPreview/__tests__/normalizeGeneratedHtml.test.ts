import { describe, expect, it } from 'vitest';
import { normalizeGeneratedHtml } from '../source/normalizeGeneratedHtml';

describe('normalizeGeneratedHtml', () => {
  it('converts single-line double-dollar formulas to inline math', () => {
    expect(normalizeGeneratedHtml('<p>Probability $$p$$ remains.</p>')).toContain('<p>Probability $p$ remains.</p>');
    expect(normalizeGeneratedHtml('<div>$$x + y$$</div>')).toContain('<div>$x + y$</div>');
  });

  it('preserves multiline display math', () => {
    const value = '$$\nx + y\n$$';
    expect(normalizeGeneratedHtml(value)).toBe(value);
  });

  it('escapes greater-than signs inside LaTeX cases environments', () => {
    expect(normalizeGeneratedHtml(String.raw`$\begin{cases}1 & x > 0\\0 & x <= 0\end{cases}$`))
      .toBe(String.raw`$\begin{cases}1 & x &gt; 0\\0 & x <= 0\end{cases}$`);
  });

  it('aligns sec9 links and IDs with sec8', () => {
    expect(normalizeGeneratedHtml('<a href="#sec9">Go</a><section id="sec9"></section>'))
      .toBe('<a href="#sec8">Go</a><section id="sec8"></section>');
  });
});
