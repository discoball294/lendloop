import { Suspense, type ReactNode } from "react";
import { MemberGate } from "@/components/member-gate";
import { MemberNav } from "@/components/member-nav";

export default function MemberLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense>
        <MemberNav />
      </Suspense>
      <main className="shell py-8 md:py-12">
        <MemberGate>{children}</MemberGate>
      </main>
    </>
  );
}
