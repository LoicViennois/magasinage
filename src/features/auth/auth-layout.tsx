import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "#/components/ui/card";
import { appConfig } from "#/config";
import { ThemeMenu } from "#/features/theme/theme-menu";

/**
 * Centered card used by every signed-out page.
 */
export function AuthLayout({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center gap-6 bg-muted/40 px-4 py-10">
      <div className="absolute top-3 right-3">
        <ThemeMenu />
      </div>
      <Link
        to="/"
        className="flex items-center gap-2 text-lg font-semibold tracking-tight"
      >
        <img src="/icon.svg" alt="" className="size-7 rounded-lg" />
        {appConfig.name}
      </Link>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1>{title}</h1>
          </CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </main>
  );
}
