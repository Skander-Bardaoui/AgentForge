import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BrandMark } from './BrandMark';

describe('BrandMark', () => {
  it('renders a decorative anvil and spark mark', () => {
    const { container } = render(<BrandMark className="h-5 w-5" />);
    const svg = container.querySelector('svg');

    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveClass('h-5', 'w-5');
    expect(container.querySelectorAll('path')).toHaveLength(5);
  });
});
