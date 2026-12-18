"use client";

import * as React from "react";

import * as TabsPrimitive from "@radix-ui/react-tabs";

import { cn } from "@/lib/utils";

const Tabs = TabsPrimitive.Root;

const TabsList = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List ref={ref} className={cn("-mb-px flex flex-nowrap pb-4", className)} {...props} />
));
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "inline-block border-b-2 border-gray-50 p-4 text-center text-sm font-medium hover:border-gray-200 disabled:cursor-not-allowed",
      // Keyboard focus: a 2px outline just inside the edge, over the bottom border. Accent unless the trigger sets
      // its own outline color (the sleep-data tabs use their tab color); cn() lets the later color win.
      "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-600",
      className,
    )}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  // Radix makes the panel focusable (tabIndex 0), as the ARIA tabs pattern does when a panel has nothing else
  // to focus. It wraps the whole chart, so give it a thin ring instead of the browser's default outline.
  <TabsPrimitive.Content
    ref={ref}
    className={cn("mt-2 focus-visible:ring-1 focus-visible:ring-accent-600/60 focus-visible:outline-none", className)}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export { Tabs, TabsList, TabsTrigger, TabsContent };
