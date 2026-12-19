"use client";

import React, { createContext, useContext, useEffect } from "react";
import type { ResourcesConfig } from "aws-amplify";
import {
  configureAmplifyClient,
  readClientAmplifyOutputs,
} from "@/lib/amplify-client";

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
  const hasConfig =
    Boolean(initialConfig && Object.keys(initialConfig).length > 0) ||
    Boolean(readClientAmplifyOutputs());

  if (typeof window !== "undefined" && initialConfig) {
    configureAmplifyClient(initialConfig);
  }

  useEffect(() => {
    configureAmplifyClient(initialConfig);
  }, [initialConfig]);

  return (
    <AmplifyConfigContext.Provider value={{ hasConfig }}>
      {children}
    </AmplifyConfigContext.Provider>
  );
}
