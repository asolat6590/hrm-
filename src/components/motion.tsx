"use client";

import { motion } from "motion/react";

const TAGS = {
  div: motion.div,
  li: motion.li,
  section: motion.section,
} as const;

export function FadeIn({
  children,
  className,
  delay = 0,
  as = "div",
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  as?: keyof typeof TAGS;
  "data-testid"?: string;
}) {
  const Tag = TAGS[as];
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, y: 16, filter: "blur(6px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration: 0.55, delay, ease: [0.2, 0.8, 0.2, 1] }}
      {...rest}
    >
      {children}
    </Tag>
  );
}
