import { Link } from 'react-router-dom';
import { Layers } from 'lucide-react';
import { EmptyState, buttonClassName } from '@renderer/components/ui';

interface FrameworkRequiredProps {
  description: string;
}

export function FrameworkRequired({ description }: FrameworkRequiredProps) {
  return (
    <EmptyState
      icon={<Layers size={20} />}
      title="No framework selected"
      description={description}
      action={
        <Link to="/framework" className={buttonClassName({ variant: 'primary', size: 'md' })}>
          Choose a framework
        </Link>
      }
    />
  );
}
