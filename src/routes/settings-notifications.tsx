import { useEffect, useState } from "react";
import { useT } from "@/lib/core";
import { SettingsNav, ToggleRow } from "@/components/settings-nav";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import {
  useFetchNotificationSettings,
  useUpdateNotificationSettings,
} from "@/hooks/apiHooks";

// Real-ified from 4 fabricated toggles (Push notifications/Email digests/
// Live alerts/Message previews) that didn't correspond to anything the
// backend tracks. NotificationResponse only has these 3 fields.
const TOGGLES = [
  ["inAppNotification", "In-app notifications", "Alerts shown inside the app"],
  ["email", "Email notifications", "Sent to your account email"],
  ["mentioned", "Mentions", "When someone @mentions you"],
] as const;

type NotificationKey = (typeof TOGGLES)[number][0];

export default function SettingsNotificationsPage() {
  const t = useT();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const { data: notificationSettings } = useFetchNotificationSettings(userObject);
  const updateNotifications = useUpdateNotificationSettings();

  const [tg, setTg] = useState<Record<NotificationKey, boolean>>({
    inAppNotification: true,
    email: true,
    mentioned: true,
  });

  useEffect(() => {
    const d = (notificationSettings as { data?: Record<NotificationKey, boolean> } | undefined)?.data;
    if (!d) return;
    setTg({
      inAppNotification: !!d.inAppNotification,
      email: !!d.email,
      mentioned: !!d.mentioned,
    });
  }, [notificationSettings]);

  const flip = (key: NotificationKey) =>
    setTg((o) => ({ ...o, [key]: !o[key] }));

  const save = () => {
    updateNotifications.mutate({
      params: tg,
      body: { email: userObject?.email, role: userObject?.role, usid: userObject?.usid },
    });
  };

  return (
    <div className="content" style={{ maxWidth: 980 }}>
      <div className="split" style={{ alignItems: "flex-start" }}>
        <SettingsNav />
        <div className="grow col gap16">
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            {TOGGLES.map(([key, label, sub], i) => (
              <div key={key}>
                <ToggleRow label={label} sub={sub} on={tg[key]} onChange={() => flip(key)} />
                {i < TOGGLES.length - 1 && <hr className="divider" />}
              </div>
            ))}
          </div>
          <button
            className="btn btn-blue btn-sm"
            style={{ alignSelf: "flex-end" }}
            disabled={updateNotifications.isPending}
            onClick={save}
          >
            {updateNotifications.isPending ? "Saving…" : t("save_changes")}
          </button>
        </div>
      </div>
    </div>
  );
}
