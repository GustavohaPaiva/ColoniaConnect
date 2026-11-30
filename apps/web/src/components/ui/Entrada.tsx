import { forwardRef, type ComponentProps } from "react";
import { cn } from "@/lib/utils";

const controle = "box-border w-full min-h-11 rounded-2xl border border-border bg-card px-3 py-2 text-sm leading-[1.4] font-normal text-foreground shadow-[0_1px_2px_#18324b0d] placeholder:text-[#94a3b8] hover:enabled:border-[#aec8e0] focus:border-brand focus:shadow-[0_0_0_3px_#287bcd33] focus:outline-none focus-visible:border-brand focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none aria-invalid:border-feedback-error aria-invalid:focus:border-feedback-error aria-invalid:focus:shadow-[0_0_0_3px_#a1263233] aria-invalid:focus-visible:border-feedback-error aria-invalid:focus-visible:shadow-[0_0_0_3px_#a1263233] disabled:cursor-not-allowed disabled:bg-[#f8fafc] disabled:text-muted-foreground max-md:min-w-0";

export const Entrada = forwardRef<HTMLInputElement, ComponentProps<"input">>(function Entrada({ className, ...props }, ref) {
  return <input ref={ref} className={cn(controle, className)} {...props} />;
});

export const AreaTexto = forwardRef<HTMLTextAreaElement, ComponentProps<"textarea">>(function AreaTexto({ className, ...props }, ref) {
  return <textarea ref={ref} className={cn(controle, "h-auto min-h-[6.5rem] resize-y py-[0.7rem]", className)} {...props} />;
});
