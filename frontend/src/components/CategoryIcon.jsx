import {
  ArrowDownToLine,
  ArrowLeftRight,
  Banknote,
  Bus,
  HeartPulse,
  ShoppingBag,
  ShoppingBasket,
  Tag,
  Ticket,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-react';

const ICONS = {
  Food: Utensils,
  Groceries: ShoppingBasket,
  Transport: Bus,
  Shopping: ShoppingBag,
  'Bills & Recharge': Zap,
  Health: HeartPulse,
  Entertainment: Ticket,
  Transfers: ArrowLeftRight,
  Cash: Banknote,
  Income: ArrowDownToLine,
  Other: Tag,
  Total: Wallet,
};

// A category the user made shows its first letter. The name is always written
// next to it, so screen readers skip the icon.
export default function CategoryIcon({ category }) {
  const Icon = ICONS[category];
  return (
    <span className="tile" aria-hidden="true">
      {Icon ? <Icon /> : <b>{[...category][0].toUpperCase()}</b>}
    </span>
  );
}
