import { SearchIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { NAV_ENTRIES } from '@/components/app/nav';
import { Button } from '@/components/ui/button';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';

/**
 * Quick search over the 7 views (shadcn Command inside its Dialog), opened
 * with Ctrl/Cmd+K or the header button.
 */
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <SearchIcon data-icon="inline-start" />
        <span className="hidden sm:inline">Search views</span>
        <kbd className="bg-muted text-muted-foreground pointer-events-none ml-1 inline-flex h-5 items-center justify-center self-center px-1.5 text-[10px] leading-none font-medium">
          Ctrl K
        </kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title="Go to a view">
        <CommandInput placeholder="Type a view name…" />
        <CommandList>
          <CommandEmpty>No matching view.</CommandEmpty>
          <CommandGroup heading="Views">
            {NAV_ENTRIES.filter((entry) => !entry.external).map((entry) => {
              const Icon = entry.icon;
              return (
                <CommandItem
                  key={entry.to}
                  onSelect={() => {
                    navigate(entry.to);
                    setOpen(false);
                  }}
                >
                  <Icon />
                  <span>{entry.label}</span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
