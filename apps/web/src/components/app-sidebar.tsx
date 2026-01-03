"use client";

import {
  AtomIcon,
  Building06Icon,
  Home01Icon,
  InboxIcon,
  MicroscopeIcon,
  Settings01Icon,
  ToolsIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

const items = [
  {
    title: "Dashboard",
    url: "/dashboard",
    icon: Home01Icon,
  },
  {
    title: "Atoms",
    url: "/atoms",
    icon: AtomIcon,
  },
  {
    title: "Treasure Trove",
    url: "/treasure-trove",
    icon: InboxIcon,
  },
  {
    title: "Workshop",
    url: "/workshop",
    icon: ToolsIcon,
  },
  {
    title: "Pavilion",
    url: "/pavilion",
    icon: Building06Icon,
  },
  {
    title: "Research",
    url: "/research",
    icon: MicroscopeIcon,
  },
  {
    title: "Settings",
    url: "/settings",
    icon: Settings01Icon,
  },
];

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <Sidebar>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Application</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname.startsWith(item.url)}
                  >
                    <Link href={item.url}>
                      <HugeiconsIcon icon={item.icon} />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
