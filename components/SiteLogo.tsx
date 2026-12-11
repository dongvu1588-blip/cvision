"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabase";

type SiteLogoProps = {
  size?: "small" | "large";
  className?: string;
};

let cachedLogoUrl: string | null | undefined;
let inflightLogoPromise: Promise<string | null> | null = null;

async function fetchSiteLogoOnce(): Promise<string | null> {
  if (cachedLogoUrl !== undefined) {
    return cachedLogoUrl;
  }

  if (inflightLogoPromise) {
    return inflightLogoPromise;
  }

  inflightLogoPromise = (async () => {
    try {
      const { data, error } = await supabase
        .from("site_settings")
        .select("logo_url")
        .eq("id", 1)
        .maybeSingle();

      if (error || !data?.logo_url) {
        cachedLogoUrl = null;
        return null;
      }

      const resolvedUrl: string = data.logo_url;
      cachedLogoUrl = resolvedUrl;
      return resolvedUrl;
    } catch {
      cachedLogoUrl = null;
      return null;
    } finally {
      inflightLogoPromise = null;
    }
  })();

  return inflightLogoPromise;
}

export default function SiteLogo({
  size = "large",
  className = "",
}: SiteLogoProps) {
  const [logoUrl, setLogoUrl] = useState<string | null>(
    cachedLogoUrl ?? null
  );

  useEffect(() => {
    let active = true;

    void fetchSiteLogoOnce().then((url) => {
      if (active && url) {
        setLogoUrl(url);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const boxSize = size === "large" ? "h-11 w-11" : "h-9 w-9";
  const textSize = size === "large" ? "text-2xl" : "text-xl";

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {logoUrl ? (
        <div
          className={`relative ${boxSize} shrink-0 overflow-hidden rounded-xl bg-white`}
        >
          <Image
            src={logoUrl}
            alt="Logo D-CAREER"
            fill
            unoptimized
            sizes="44px"
            onError={() => {
              cachedLogoUrl = null;
              setLogoUrl(null);
            }}
            className="object-contain"
          />
        </div>
      ) : (
        <div
          className={`flex ${boxSize} shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-300 via-blue-500 to-blue-700 text-xl font-extrabold text-white shadow-lg shadow-blue-200`}
        >
          D
        </div>
      )}

      <span
        className={`bg-gradient-to-r from-sky-500 to-blue-700 bg-clip-text ${textSize} font-extrabold tracking-tight text-transparent`}
      >
        D-CAREER
      </span>
    </div>
  );
}
