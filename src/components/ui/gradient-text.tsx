"use client"

import { useMemo, type ElementType, type HTMLAttributes, type ReactNode } from "react";
import { motion, type MotionProps } from "framer-motion";
import { cn } from "@/lib/utils";

interface GradientTextProps extends Omit<HTMLAttributes<HTMLElement>, keyof MotionProps> {
  children: ReactNode;
  as?: ElementType;
}

export function GradientText({ as: Component = "span", className, children, ...props }: GradientTextProps) {
  const MotionComponent = useMemo(() => motion.create(Component), [Component]);

  return (
    <MotionComponent className={cn("gradient-text", className)} {...props}>
      {children}
    </MotionComponent>
  );
}
