import { useState } from "react";
import { api } from "@/lib/api";
import { useResource } from "@/lib/useResource";
import { RecoveryKeyOverlay } from "@/components/RecoveryKeyOverlay";

type RecoveryKeyStatus = {
  configured: boolean;
  recovery_key?: string;
  acknowledged?: boolean;
};

const fetchStatus = () =>
  api.get<RecoveryKeyStatus>("/api/backups/recovery-key");

export function RecoveryKeyGate() {
  const status = useResource("recovery-key-gate", fetchStatus);
  const [closed, setClosed] = useState(false);
  const data = status.data;

  if (closed || !data?.configured || !data.recovery_key || data.acknowledged)
    return null;

  return (
    <RecoveryKeyOverlay
      recoveryKey={data.recovery_key}
      mandatory
      onAcknowledge={() => api.post("/api/backups/recovery-key/ack")}
      onClose={() => setClosed(true)}
    />
  );
}
