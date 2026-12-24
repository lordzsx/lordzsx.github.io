import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { CheckSquare, Copy, ExternalLink, Link2, Search, Sparkles } from 'lucide-react';
import { openQuickActions } from '@/lib/quickActions';
import { startMultiSelect } from '@/lib/multiSelect';
import { getDisplayTitle } from '@/lib/titleSystem';
import { useLang } from '@/lib/i18n';
import { useToast } from '@/components/ui/use-toast';

/**
 * Native-feeling right-click menu for work cards, for the mouse only: cards
 * never open it for a finger or a pen (see pointerKind.js). The card dispatches
 * `zord-context-menu` with its item/path; the host renders at the pointer and
 * keeps the same actions one keyboard step away.
 */
export default function DesktopContextMenu() {
  const { t, dir } = useLang();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [menu, setMenu] = useState(null);
  const [pos, setPos] = useState(null);
  const [active, setActive] = useState(0);
  const menuRef = useRef(null);
  const itemRefs = useRef([]);
  const activeRef = useRef(0);

  useEffect(() => {
    const onOpen = (e) => {
      const detail = e.detail || {};
      if (!detail.item) return;
      setMenu({ ...detail, title: getDisplayTitle(detail.item) || detail.item.title || '' });
      setPos({ x: detail.x || 0, y: detail.y || 0 });
      activeRef.current = 0;
      setActive(0);
    };
    const onClose = () => setMenu(null);
    window.addEventListener('zord-context-menu', onOpen);
    window.addEventListener('resize', onClose);
    window.addEventListener('scroll', onClose, true);
    return () => {
      window.removeEventListener('zord-context-menu', onOpen);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('scroll', onClose, true);
    };
  }, []);

  useEffect(() => {
    if (!menu) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); setMenu(null); }
      else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = (activeRef.current + 1) % itemRefs.current.length;
        activeRef.current = next;
        setActive(next);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const next = (activeRef.current + itemRefs.current.length - 1) % itemRefs.current.length;
        activeRef.current = next;
        setActive(next);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        itemRefs.current[activeRef.current]?.click();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);

  useEffect(() => {
    if (!menu) return undefined;
    const id = window.setTimeout(() => itemRefs.current[0]?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [menu]);

  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const pad = 10;
    setPos({
      x: Math.max(pad, Math.min(menu.x || 0, window.innerWidth - rect.width - pad)),
      y: Math.max(pad, Math.min(menu.y || 0, window.innerHeight - rect.height - pad)),
    });
  }, [menu]);

  const copy = useCallback(async (text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: t('desktopMenu.copied') });
    } catch {
      toast({ title: t('desktopMenu.copyFailed'), variant: 'destructive' });
    }
  }, [t, toast]);

  if (!menu) return null;

  const path = menu.path || '';
  const title = menu.title || '';
  const section = menu.section || 'anime';
  const actions = [
    {
      key: 'open',
      icon: ExternalLink,
      label: t('desktopMenu.open'),
      disabled: !path,
      run: () => navigate(path),
    },
    {
      key: 'newTab',
      icon: ExternalLink,
      label: t('desktopMenu.newTab'),
      disabled: !path,
      run: () => window.open(path, '_blank', 'noopener,noreferrer'),
    },
    {
      key: 'quick',
      icon: Sparkles,
      label: t('desktopMenu.quick'),
      run: () => openQuickActions(menu.item, section),
    },
    ...(menu.selectItem ? [{
      key: 'select',
      icon: CheckSquare,
      label: t('multiSelectBar.selectSeveral'),
      run: () => startMultiSelect(menu.selectItem, section),
    }] : []),
    {
      key: 'copyTitle',
      icon: Copy,
      label: t('desktopMenu.copyTitle'),
      disabled: !title,
      run: () => copy(title),
    },
    {
      key: 'copyLink',
      icon: Link2,
      label: t('desktopMenu.copyLink'),
      disabled: !path,
      run: () => copy(`${window.location.origin}${path}`),
    },
    {
      key: 'search',
      icon: Search,
      label: t('desktopMenu.search'),
      disabled: !title,
      run: () => navigate(`/discover?q=${encodeURIComponent(title)}&focus=search`),
    },
  ];

  itemRefs.current.length = actions.length;

  const run = (action) => {
    if (action.disabled) return;
    setMenu(null);
    action.run();
  };

  return createPortal(
    <>
      <div className="fixed inset-0 z-[220]" onMouseDown={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null); }} />
      <div
        ref={menuRef}
        role="menu"
        aria-label={t('desktopMenu.title')}
        dir={dir}
        className="fixed z-[221] w-[238px] overflow-hidden rounded-2xl border border-white/[0.10] p-1.5"
        style={{
          left: pos?.x ?? menu.x,
          top: pos?.y ?? menu.y,
          background: 'linear-gradient(180deg, rgba(24,24,27,0.99), rgba(8,8,10,0.995))',
          boxShadow: '0 24px 60px -20px rgba(0,0,0,1), inset 0 1px 0 rgba(255,255,255,0.07)',
          backdropFilter: 'blur(24px) saturate(150%)',
          WebkitBackdropFilter: 'blur(24px) saturate(150%)',
        }}
      >
        <div className="border-b border-white/[0.06] px-2.5 pb-2 pt-1.5">
          <p className="truncate text-[11px] font-black text-white/85" dir="auto">{title || t('desktopMenu.title')}</p>
          <p className="mt-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-white/25">
            {section === 'manga' ? t('desktopMenu.manga') : t('desktopMenu.anime')}
          </p>
        </div>
        <div className="pt-1">
          {actions.map((action, index) => {
            const Icon = action.icon;
            return (
              <button
                key={action.key}
                ref={(el) => { itemRefs.current[index] = el; }}
                type="button"
                role="menuitem"
                disabled={action.disabled}
                onMouseEnter={() => { activeRef.current = index; setActive(index); }}
                onClick={() => run(action)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-start text-[11px] font-bold transition-colors ${
                  action.disabled
                    ? 'cursor-not-allowed text-white/20'
                    : active === index
                      ? 'bg-primary/15 text-white'
                      : 'text-white/65 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon size={13} className={active === index && !action.disabled ? 'text-primary' : ''} />
                <span className="flex-1 truncate">{action.label}</span>
                {action.key === 'newTab' && <span className="text-[9px] text-white/20">⌘</span>}
              </button>
            );
          })}
        </div>
      </div>
    </>,
    document.body,
  );
}
