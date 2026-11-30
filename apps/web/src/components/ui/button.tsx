import { forwardRef, type ComponentProps, type MouseEvent } from "react";
import { Loader2 } from "lucide-react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex h-11 min-h-11 w-fit items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:[&_svg]:animate-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-sm hover:bg-brand-dark",
        outline: "border border-border bg-card text-foreground shadow-sm hover:bg-accent",
        danger: "bg-feedback-error text-white shadow-sm hover:brightness-95 focus-visible:shadow-[0_0_0_3px_#a1263233]",
        ghost: "bg-transparent text-foreground shadow-none hover:bg-accent",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

type PropriedadesBotao = ComponentProps<"button"> & VariantProps<typeof buttonVariants> & {
  asChild?: boolean;
  loading?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, PropriedadesBotao>(function Button({ className, variant, asChild = false, loading = false, disabled, type, onClick, children, ...props }, ref) {
  const Component = asChild ? Slot : "button";
  const ocupado = Boolean(loading);
  const inativo = Boolean(disabled || ocupado);
  return (
    <Component
      ref={ref}
      data-slot="button"
      data-variant={variant ?? "default"}
      className={cn(buttonVariants({ variant }), type === "submit" && "justify-self-start", className)}
      {...props}
      {...(asChild ? {} : { type: type ?? "button" })}
      aria-busy={ocupado ? true : undefined}
      disabled={inativo}
      onClick={(evento: MouseEvent<HTMLButtonElement>) => {
        if (inativo) {
          evento.preventDefault();
          evento.stopPropagation();
          return;
        }
        onClick?.(evento);
      }}
    >
      {asChild ? children : <>{ocupado ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden /> : null}{children}</>}
    </Component>
  );
});
