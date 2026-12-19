import { motion, type HTMLMotionProps } from "motion/react";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

type Variant = "solid" | "outline" | "ghost";

const styles: Record<Variant, string> = {
  solid: "border border-transparent text-white shadow-[0_8px_24px_-8px_var(--btn-shadow)] hover:shadow-[0_10px_30px_-6px_var(--btn-shadow)]",
  outline: "border-2 border-text bg-transparent text-text hover:bg-surface2",
  ghost: "border border-border bg-surface2 text-text hover:border-muted",
};

// Bouton commun : "solid" (action principale), "outline" (action visible), "ghost" (action secondaire).
export function Button({ variant = "outline", icon: Icon, children, className = "", style, ...props }: Omit<HTMLMotionProps<"button">, "children"> & { variant?: Variant; icon?: LucideIcon; children?: ReactNode }) {
  return (
    <motion.button
      type="button"
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-[color,background-color,border-color,box-shadow] ${styles[variant]} ${className}`}
      style={variant === "solid" ? { background: "linear-gradient(135deg, var(--btn-a), var(--btn-b))", ...style } : style}
      {...props}
    >
      {Icon && <Icon size={18} strokeWidth={2} aria-hidden="true" />}
      {children}
    </motion.button>
  );
}
