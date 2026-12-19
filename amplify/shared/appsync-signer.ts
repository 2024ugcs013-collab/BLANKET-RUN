import { SignatureV4 } from "@smithy/signature-v4";
import { Sha256 } from "@aws-crypto/sha256-js";
import { defaultProvider } from "@aws-sdk/credential-provider-node";

export async function publishAppSyncEvent(channel: string, payload: unknown) {
  const endpoint = process.env.APPSYNC_ENDPOINT;
  if (!endpoint) return;
  const url = new URL(endpoint);
  const body = JSON.stringify({
    query: `mutation PublishEvent($channel: String!, $payload: AWSJSON!) { publishEvent(channel: $channel, payload: $payload) { channel payload } }`,
    variables: { channel, payload: JSON.stringify(payload) },
  });

  const signer = new SignatureV4({
    credentials: defaultProvider(),
    region: process.env.AWS_REGION || "ap-southeast-2",
    service: "appsync",
    sha256: Sha256,
  });

  const signed = await signer.sign({
    method: "POST",
    hostname: url.hostname,
    path: url.pathname,
    protocol: url.protocol,
    headers: { host: url.hostname, "content-type": "application/json" },
    body,
  });

  const resp = await fetch(endpoint, {
    method: "POST",
    headers: signed.headers as Record<string, string>,
    body,
  });
  if (!resp.ok) {
    console.error("AppSync publishEvent HTTP error", resp.status, await resp.text().catch(() => ""));
  }
}