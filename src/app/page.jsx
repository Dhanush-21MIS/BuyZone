import { Suspense } from "react";
import { StorefrontClient } from "@/components/StorefrontClient";
export default function HomePage() {
    return (<Suspense fallback={<div className="max-w-[1280px] mx-auto p-6 text-sm text-[#878787]">
          Loading MyKart...
        </div>}>
      <StorefrontClient />
    </Suspense>);
}
