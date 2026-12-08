import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { Checkbox } from './Checkbox';
import { Drawer } from './Drawer';
import { EmptyState } from './EmptyState';
import { Input } from './Input';
import { Modal } from './Modal';
import { Tabs, type TabItem } from './Tabs';
import { Toast } from './Toast';
import { Toggle } from './Toggle';

const tabs: readonly TabItem<'one' | 'two'>[] = [
  { value: 'one', label: 'One' },
  { value: 'two', label: 'Two' },
];

describe('UI primitives', () => {
  it('disables a button while loading', () => {
    const onClick = vi.fn();

    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Save' });

    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('links input labels, hints, and validation errors', () => {
    render(<Input label="Project name" error="A name is required." />);

    const input = screen.getByLabelText('Project name');

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('A name is required.');
  });

  it('reports checkbox and switch changes', () => {
    const onCheckboxChange = vi.fn();
    const onToggleChange = vi.fn();

    render(
      <>
        <Checkbox label="Enable checks" onChange={onCheckboxChange} />
        <Toggle
          label="Dark mode"
          description="Use the dark theme."
          checked
          onCheckedChange={onToggleChange}
        />
      </>,
    );

    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable checks' }));
    fireEvent.click(screen.getByRole('switch', { name: /Dark mode/ }));

    expect(onCheckboxChange).toHaveBeenCalled();
    expect(onToggleChange).toHaveBeenCalledWith(false);
  });

  it('moves between tabs with the keyboard', () => {
    const onValueChange = vi.fn();

    render(<Tabs items={tabs} value="one" onValueChange={onValueChange} ariaLabel="Views" />);

    fireEvent.keyDown(screen.getByRole('tab', { name: 'One' }), { key: 'ArrowRight' });

    expect(onValueChange).toHaveBeenCalledWith('two');
  });

  it('closes a modal on Escape and restores page scrolling', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Modal open onClose={onClose} title="Confirm">
        Body
      </Modal>,
    );

    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Confirm' }), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <Modal open={false} onClose={onClose} title="Confirm">
        Body
      </Modal>,
    );
    expect(document.body.style.overflow).toBe('');
  });

  it('renders a drawer and closes from its close button', () => {
    const onClose = vi.fn();

    render(
      <Drawer open onClose={onClose} title="Skill details">
        Content
      </Drawer>,
    );

    expect(screen.getByRole('dialog', { name: 'Skill details' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close drawer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders empty state actions and dismissible toasts', () => {
    const onClose = vi.fn();

    render(
      <>
        <EmptyState
          title="Nothing here"
          description="Try another filter."
          action={<button type="button">Reset</button>}
        />
        <Toast tone="success" title="Saved" onClose={onClose} />
      </>,
    );

    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
