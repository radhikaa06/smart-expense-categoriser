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
  Total: Wallet,
};

// The name of the category is always written next to it, so screen readers
// skip the icon.
export default function CategoryIcon({ category }) {
  const Icon = ICONS[category] ?? Tag;
  return (
    <span className="tile" aria-hidden="true">
      <Icon />
    </span>
  );
}
