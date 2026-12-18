"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { ResourcesConfig } from "aws-amplify";
import { configureAmplifyClient } from "@/lib/amplify-client";

interface AmplifyContextValue {
  hasConfig: boolean;
}

const AmplifyConfigContext = createContext<AmplifyContextValue>({
  hasConfig: false,
});

export function useAmplifyConfigStatus() {
  return useContext(AmplifyConfigContext);
}

export function AmplifyProvider({
  initialConfig,
  children,
}: {
  initialConfig?: ResourcesConfig | null;
  children: React.ReactNode;
}) {
  const [hasConfig] = useState(() =>
    Boolean(initialConfig || process.env.NEXT_PUBLIC_AMPLIFY_OUTPUTS)
  );

  if (initialConfig) {
    configureAmplifyClient(initialConfig);
  }

  useEffect(() => {
    configureAmplifyClient(initialConfig ?? undefined);
  }, [initialConfig]);

  return (
    <AmplifyConfigContext.Provider value={{ hasConfig }}>
      {children}
    </AmplifyConfigContext.Provider>
  );
}
