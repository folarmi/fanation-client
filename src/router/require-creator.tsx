// src/router/require-creator.tsx
//
// Nothing previously stopped a non-creator (VIEWER) account from reaching
// any /studio/* route — ProtectedRoute only checks for a token, not role,
// and _shell.tsx's "Become a creator" button turned out to just flip a
// local Zustand flag nothing else even reads anymore and drop the person
// straight into /studio, no real account change involved. Once there,
// studio/content.tsx's real PostComposer has no role check of its own
// either, so a viewer could genuinely publish content as if they were a
// creator. This is the actual enforcement boundary; the button fix in
// _shell.tsx is just about not lying about what it does.

import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useRef, useEffect } from "react";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useAppStore } from "@/lib/core";

export default function RequireCreator() {
  const location = useLocation();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const toast = useAppStore((s) => s.toast);
  const isCreator = userObject?.role === "CREATOR";

  const toldRef = useRef(false);
  useEffect(() => {
    if (isCreator || toldRef.current) return;
    toldRef.current = true;
    toast("Creator Studio is only available to creator accounts", "err");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCreator]);

  if (!isCreator) {
    return <Navigate to="/feed" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
