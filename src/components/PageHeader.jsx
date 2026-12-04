import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';

export default function PageHeader({ title, subtitle, count, onAdd, addLabel = 'إضافة' }) {
  return (
    <div className="flex items-center justify-between mb-5">
      <div className="flex items-center gap-3">
        <h2 className="text-xl font-bold text-foreground">{title}</h2>
        {count !== undefined && (
          <span className="text-xs px-2.5 py-1 rounded-full bg-neon/10 text-neon border border-neon/20 font-medium">
            {count}
          </span>
        )}
      </div>
      {onAdd && (
        <Button
          onClick={onAdd}
          size="sm"
          className="bg-neon text-black font-bold hover:bg-neon/90 rounded-xl h-9 px-4 min-w-[48px] min-h-[48px] text-xs"
        >
          <Plus size={16} className="ml-1" />
          {addLabel}
        </Button>
      )}
    </div>
  );
}