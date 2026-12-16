"use client";
import { supabase } from "@/lib/supabase";

import { useEffect, useState } from "react";

export default function PushNotificationManager() {
  const [isSupported, setIsSupported] = useState(false);
  const [subscription, setSubscription] = useState<PushSubscription | null>(
    null,
  );

  async function registerServiceWorker() {
    const registration = await navigator.serviceWorker.register("/sw.js");
    const sub = await registration.pushManager.getSubscription();
    return sub;
  }

  async function subscribeToPush() {
    try {
      const registration = await navigator.serviceWorker.ready;
      const sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(
          process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
        ),
      });

      // Hantar subscription ke backend
      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: {
          Authorization:
            "Bearer " +
            (await supabase.auth.getSession()).data.session?.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(sub),
      });

      if (!response.ok) throw new Error("Gagal menyimpan langganan");
      setSubscription(sub);
      alert("Notifikasi skrin berjaya diaktifkan!");
    } catch (error) {
      console.error("Gagal mendaftar push notification:", error);
    }
  }

  useEffect(() => {
    if ("serviceWorker" in navigator && "PushManager" in window) {
      void registerServiceWorker()
        .then((sub) => {
          setSubscription(sub);
          setIsSupported(true);
        })
        .catch(() => setIsSupported(false));
    }
  }, []);

  if (!isSupported) return null;

  return (
    <div style={{ padding: "8px 0" }}>
      {!subscription ? (
        <button
          onClick={subscribeToPush}
          style={{
            backgroundColor: "#224c6a",
            color: "#fff",
            padding: "8px 14px",
            borderRadius: "6px",
            border: "none",
            cursor: "pointer",
            fontSize: "13px",
            fontWeight: "bold",
          }}
        >
          📲 Aktifkan Notifikasi Skrin Telefon
        </button>
      ) : (
        <span style={{ fontSize: "12px", color: "#16a34a", fontWeight: "600" }}>
          ✅ Notifikasi Skrin Aktif
        </span>
      )}
    </div>
  );
}

// Utility function
function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}
