import type { ReactNode } from "react";
import { AwningHeader } from "#/components/app/awning-header";
import { Card, CardContent } from "#/components/ui/card";
import { ThemeMenu } from "#/features/theme/theme-menu";
import { GitHubLink } from "#/components/app/github-link";
import { HomeLink } from "#/components/app/home-link";
import { AboutDialog } from "#/components/app/about-dialog";

/**
 * Every signed-out page: the shop's awning, a lettered title and the form
 * on a white sheet.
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
    <div className="flex min-h-svh flex-col">
      {/* Signed out, the bar points to the code, About and the other projects, as
          on the other loicviennois.com apps. Signed in, About stays and
          the account menu takes the links' place (routes/_authed.tsx). */}
      <AwningHeader>
        <GitHubLink />
        <AboutDialog />
        <ThemeMenu />
        <HomeLink />
      </AwningHeader>
      <main className="flex flex-1 justify-center px-4 pt-14 pb-12 sm:pt-20">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col gap-3">
            <h1 className="lettering text-4xl leading-none">{title}</h1>
            {description && (
              <p className="text-pretty text-muted-foreground">{description}</p>
            )}
          </div>
          <Card>
            <CardContent>{children}</CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
