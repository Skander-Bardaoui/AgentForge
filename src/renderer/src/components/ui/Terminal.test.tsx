import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Terminal } from './Terminal';

const writeText = vi.fn<(text: string) => Promise<void>>();

describe('Terminal', () => {
  beforeEach(() => {
    writeText.mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
  });

  it('copies all output lines and confirms the action', async () => {
    render(
      <Terminal
        title="Install log"
        lines={[
          { text: 'Starting install', stream: 'system' },
          { text: 'Installed NestJS CLI', stream: 'stdout' },
          { text: 'Retrying once', stream: 'stderr' },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        'Starting install\nInstalled NestJS CLI\nRetrying once',
      );
    });
    expect(screen.getByText('Copied')).toBeInTheDocument();
  });

  it('scrolls to the latest line', () => {
    const { rerender } = render(<Terminal lines={[]} />);
    const log = screen.getByRole('log');

    Object.defineProperty(log, 'scrollHeight', {
      configurable: true,
      value: 240,
    });

    rerender(<Terminal lines={[{ text: 'line one' }, { text: 'line two' }]} />);

    expect(log.scrollTop).toBe(240);
  });

  it('shows an empty state before output arrives', () => {
    render(<Terminal lines={[]} />);

    expect(screen.getByText('No output yet.')).toBeInTheDocument();
  });
});
