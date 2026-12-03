// // src/components/post-card/PostComposer.tsx
// //
// // The new design's version of the old CommentBox in its top-level-post form
// // (no `commentId`). Carried over from it:
// //   - text with @mention autocomplete       (useMentions / MentionDropdown)
// //   - attachments, with the 10MB / 50MB rules and PostUploader's file types
// //   - drag-and-drop onto the composer       (PostUploader had it)
// //   - voice notes                           (VoiceRecorderModal)
// //   - polls                                 (the toolbar's poll button swaps in
// //                                            PollComposer, as CommentBox swapped
// //                                            in <Poll />)
// //
// // `initialFiles`: lets a caller open the composer already holding files the
// // person picked BEFORE it existed — e.g. the feed's compact camera icon opens
// // its own hidden file input directly (a real, synchronous click — guaranteed
// // to open the OS dialog on the first try) and only mounts this composer once
// // something's been picked, instead of opening an empty composer and hoping a
// // second click on its OWN camera icon reaches a hidden input in time.
// //   - scheduling: the calendar button switches the composer to "schedule for
// //     later" — pick a date and time and the button becomes "Schedule post"
// //   - the exact request:  POST contents
// //       { message, mentions, scheduledFor, mediaFiles, mediaType }
// //     where `scheduledFor` is null for a normal post, or the picked local time
// //     as a UTC ISO string (combineDateAndTimeToISO, unchanged).
// //
// // Two improvements over CommentBox:
// //   - your text and attachments are only cleared once the post actually
// //     succeeds, so a failed request doesn't eat what you wrote
// //   - a half-filled schedule is blocked. In CommentBox, switching to schedule
// //     mode and leaving the date or time empty produced scheduledFor = null,
// //     so the post was published IMMEDIATELY. Now both must be set, and the
// //     moment must still be in the future.
// //
// // Self-contained (`onClose` / `onPosted`), so it can sit inline in the feed or
// // be dropped inside a modal.

// import { useEffect, useRef, useState } from "react";
// import { Avatar } from "@/lib/ui";
// import { useCustomMutation } from "@/hooks/api/use-api";
// import { useUploadFiles } from "@/hooks/useUploadFiles"; // port from the old project if it isn't in the new one yet
// import { getMediaType } from "@/utils/helper";
// import { useAppSelector } from "@/services/hook";
// import type { RootState } from "@/services/store";
// import { useNotify } from "@/hooks/useNotify";
// import { useFileQueue } from "@/hooks/useFileQueue";
// import { useInvalidateContent } from "@/hooks/useContentInteractions";
// import { useMentionUsers, useMentions } from "@/hooks/useMentions";
// import { MentionDropdown } from "./mention-dropdown";
// import { MediaAttachments } from "./media-attachements";
// import { PostToolbar } from "./post-toolbar";
// import { VoiceRecorderModal } from "./VoiceRecorderModal";
// import {
//   combineDateAndTimeToISO,
//   formatScheduleDate,
//   formatScheduleTime,
//   isFuture,
//   userTimeZone,
// } from "@/utils/schedule";
// import { PollComposer } from "./poll-composer";
// import { SchedulePicker } from "./schedule-picker";

// export function PostComposer({
//   onClose,
//   onPosted,
//   initialMode = "post",
//   initialScheduling = false,
//   initialFiles,
// }: {
//   onClose: () => void;
//   onPosted?: () => void;
//   initialMode?: "post" | "poll";
//   /** Open with "schedule for later" already switched on. */
//   initialScheduling?: boolean;
//   /** Files already picked before this composer existed — see the note above. */
//   initialFiles?: File[];
// }) {
//   const notify = useNotify();
//   const invalidate = useInvalidateContent();
//   const { userObject } = useAppSelector((s: RootState) => s.auth);

//   const textareaRef = useRef<HTMLTextAreaElement>(null);
//   const [mode, setMode] = useState<"post" | "poll">(initialMode);
//   const [text, setText] = useState("");
//   const [recorderOpen, setRecorderOpen] = useState(false);
//   const [dragging, setDragging] = useState(false);
//   const [scheduling, setScheduling] = useState(initialScheduling);
//   const [eventDate, setEventDate] = useState(""); // "YYYY-MM-DD", local
//   const [eventTime, setEventTime] = useState(""); // "HH:mm", local
//   const { files, addFiles, removeFile, clear, totalMB } = useFileQueue();

//   // Runs once, on mount — this composer is only ever created fresh (the feed
//   // unmounts it entirely by rendering the compact card again), so there's no
//   // risk of re-adding the same files on a later re-render.
//   useEffect(() => {
//     if (initialFiles?.length) addFiles(initialFiles);
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, []);

//   const { mentionableUsers, isLoading: mentionUsersLoading } =
//     useMentionUsers();
//   const {
//     mentionQuery,
//     filteredUsers,
//     highlightedIndex,
//     dropdownPos,
//     handleTextareaChange,
//     handleKeyDown,
//     pickMention,
//     closeMentionDropdown,
//     mentionIds,
//   } = useMentions(textareaRef, mentionableUsers);

//   const {
//     uploadFiles,
//     isUploading,
//     reset: resetUpload,
//   } = useUploadFiles({
//     usid: userObject?.usid,
//     onError: (error: any) => notify.error(error?.message || "Upload failed"),
//   });

//   const createPost = useCustomMutation({
//     endpoint: "contents",
//     onSuccessCallback: () => {
//       invalidate();
//       setText("");
//       clear();
//       resetUpload();
//       onPosted?.();
//       onClose();
//     },
//     successMessage: () =>
//       scheduling ? "Post scheduled" : "Post added successfully",
//     onError: (err: any) =>
//       notify.error(err?.response?.data?.message || "An error occurred"),
//   });

//   const busy = createPost.isPending || isUploading;
//   const scheduleReady = !scheduling || (!!eventDate && !!eventTime);
//   const canPost =
//     (text.trim().length > 0 || files.length > 0) && scheduleReady && !busy;

//   const submit = async () => {
//     if (!text.trim() && files.length === 0) {
//       notify.error("Post message or media is required");
//       return;
//     }
//     if (busy) return;

//     let scheduledFor: string | null = null;
//     if (scheduling) {
//       if (!eventDate || !eventTime) {
//         notify.error("Pick a date and time for your scheduled post");
//         return;
//       }
//       if (!isFuture(eventDate, eventTime)) {
//         notify.error("Scheduled time must be in the future");
//         return;
//       }
//       scheduledFor = combineDateAndTimeToISO(eventDate, eventTime);
//     }

//     const base = { message: text.trim(), mentions: mentionIds, scheduledFor };
//     if (files.length === 0) {
//       createPost.mutate({ ...base, mediaFiles: [] });
//       return;
//     }
//     try {
//       const mediaLinks = await uploadFiles(files);
//       createPost.mutate({
//         ...base,
//         mediaFiles: mediaLinks,
//         mediaType: getMediaType(files),
//       });
//     } catch (error) {
//       console.error("Upload failed:", error); // useUploadFiles' onError already told the user
//     }
//   };

//   const handleRecordingComplete = (blob: Blob) => {
//     // Name the file after what the browser actually recorded (Safari makes mp4).
//     const ext = blob.type.includes("mp4")
//       ? "m4a"
//       : blob.type.includes("ogg")
//         ? "ogg"
//         : "webm";
//     addFiles([
//       new File([blob], `voice-note-${Date.now()}.${ext}`, { type: blob.type }),
//     ]);
//     notify.success("Voice note added successfully");
//   };

//   // ── Poll mode: the old box swapped itself for the poll form ────────────────
//   if (mode === "poll") {
//     return (
//       <PollComposer
//         onClose={() => setMode("post")}
//         onPosted={() => {
//           onPosted?.();
//           onClose();
//         }}
//       />
//     );
//   }

//   return (
//     <div
//       className="card col gap12"
//       style={{
//         padding: 16,
//         outline: dragging ? "2px solid var(--blue-ink)" : undefined,
//         outlineOffset: -2,
//       }}
//       onDragOver={(e) => {
//         e.preventDefault();
//         setDragging(true);
//       }}
//       onDragLeave={() => setDragging(false)}
//       onDrop={(e) => {
//         e.preventDefault();
//         setDragging(false);
//         addFiles(Array.from(e.dataTransfer.files));
//       }}
//     >
//       <div className="row gap12" style={{ alignItems: "flex-start" }}>
//         <Avatar name="You" size={40} />
//         <div className="grow" style={{ position: "relative" }}>
//           <textarea
//             ref={textareaRef}
//             className="input"
//             placeholder="Share something with your fans…"
//             rows={4}
//             autoFocus
//             value={text}
//             style={{ resize: "none", width: "100%" }}
//             onChange={(e) => {
//               setText(e.target.value);
//               handleTextareaChange(
//                 e.target.value,
//                 e.target.selectionStart ?? 0,
//               );
//             }}
//             onKeyDown={(e) => {
//               handleKeyDown(e, text, setText); // handles Enter/Tab/arrows while the mention list is open
//               if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
//                 e.preventDefault();
//                 submit();
//               }
//             }}
//           />
//           {mentionQuery !== null && (
//             <MentionDropdown
//               candidates={filteredUsers}
//               isLoading={mentionUsersLoading}
//               highlightedIndex={highlightedIndex}
//               position={dropdownPos}
//               onSelect={(user) => pickMention(user, text, setText)}
//               onClose={closeMentionDropdown}
//             />
//           )}
//         </div>
//       </div>

//       <div style={{ paddingLeft: 52 }}>
//         <MediaAttachments
//           files={files}
//           onRemove={removeFile}
//           totalMB={totalMB}
//           maxMB={50}
//         />
//       </div>

//       {scheduling && (
//         <div className="col gap8" style={{ paddingLeft: 52 }}>
//           <div className="row between">
//             <span className="up muted">Schedule for later</span>
//             <button
//               type="button"
//               className="muted t12"
//               onClick={() => setScheduling(false)}
//             >
//               Post now instead
//             </button>
//           </div>
//           <SchedulePicker
//             date={eventDate}
//             time={eventTime}
//             onDateChange={setEventDate}
//             onTimeChange={setEventTime}
//           />
//           <span className="muted t12">
//             {eventDate && eventTime
//               ? `Publishes ${formatScheduleDate(eventDate)} at ${formatScheduleTime(eventTime)} · ${userTimeZone()}`
//               : `Times are in your local timezone (${userTimeZone()})`}
//           </span>
//         </div>
//       )}

//       <div className="row between">
//         <PostToolbar
//           onFilesSelected={addFiles}
//           ifPoll
//           ifRecord
//           ifSchedule
//           scheduleActive={scheduling}
//           onStartPoll={() => setMode("poll")}
//           onRecordClick={() => setRecorderOpen(true)}
//           onToggleSchedule={() => setScheduling((v) => !v)}
//         />
//         <div className="row gap10">
//           <button
//             type="button"
//             className="btn btn-ghost btn-sm"
//             onClick={onClose}
//           >
//             Cancel
//           </button>
//           <button
//             type="button"
//             className="btn btn-blue btn-sm"
//             disabled={!canPost}
//             onClick={submit}
//           >
//             {busy
//               ? scheduling
//                 ? "Scheduling…"
//                 : "Posting…"
//               : scheduling
//                 ? "Schedule post"
//                 : "Post"}
//           </button>
//         </div>
//       </div>

//       <VoiceRecorderModal
//         isOpen={recorderOpen}
//         onClose={() => setRecorderOpen(false)}
//         onRecordingComplete={handleRecordingComplete}
//       />
//     </div>
//   );
// }

// src/components/post-composer.tsx
//
// The new design's version of the old CommentBox in its top-level-post form
// (no `commentId`). Carried over from it:
//   - text with @mention autocomplete       (useMentions / MentionDropdown)
//   - attachments, with the 10MB / 50MB rules and PostUploader's file types
//   - drag-and-drop onto the composer       (PostUploader had it)
//   - voice notes                           (VoiceRecorderModal)
//   - polls                                 (the toolbar's poll button swaps in
//                                            PollComposer, as CommentBox swapped
//                                            in <Poll />)
//
// `initialFiles`: lets a caller open the composer already holding files the
// person picked BEFORE it existed — e.g. the feed's compact camera icon opens
// its own hidden file input directly (a real, synchronous click — guaranteed
// to open the OS dialog on the first try) and only mounts this composer once
// something's been picked, instead of opening an empty composer and hoping a
// second click on its OWN camera icon reaches a hidden input in time.
//   - scheduling: the calendar button switches the composer to "schedule for
//     later" — pick a date and time and the button becomes "Schedule post"
//   - the exact request:  POST contents
//       { message, mentions, scheduledFor, mediaFiles, mediaType }
//     where `scheduledFor` is null for a normal post, or the picked local time
//     as a UTC ISO string (combineDateAndTimeToISO, unchanged).
//
// Two improvements over CommentBox:
//   - your text and attachments are only cleared once the post actually
//     succeeds, so a failed request doesn't eat what you wrote
//   - a half-filled schedule is blocked. In CommentBox, switching to schedule
//     mode and leaving the date or time empty produced scheduledFor = null,
//     so the post was published IMMEDIATELY. Now both must be set, and the
//     moment must still be in the future.
//
// `framed`: every modal in ModalHost.tsx renders its content directly into
// the host's own `.modal` card — none of them bring their own background or
// padding. This component normally does (standalone in the feed it needs
// its own card), so a caller that already sits inside a card (ModalHost's
// ComposeModal) passes `framed={false}` to skip that outer chrome and avoid
// a card nested inside a card. Defaults to true — unchanged everywhere else.
//
// Self-contained (`onClose` / `onPosted`), so it can sit inline in the feed or
// be dropped inside a modal.

import { useEffect, useRef, useState } from "react";
import { Avatar, Icon } from "@/lib/ui";
import { useCustomMutation } from "@/hooks/api/use-api";
import { useUploadFiles } from "@/hooks/useUploadFiles"; // port from the old project if it isn't in the new one yet
import { getMediaType } from "@/utils/helper";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useFetchProfile } from "@/hooks/apiHooks";
import { useNotify } from "@/hooks/useNotify";
import { useFileQueue } from "@/hooks/useFileQueue";
import { useInvalidateContent } from "@/hooks/useContentInteractions";
import { useMentionUsers, useMentions } from "@/hooks/useMentions";

import {
  combineDateAndTimeToISO,
  formatScheduleDate,
  formatScheduleTime,
  isFuture,
  userTimeZone,
} from "@/utils/schedule";
import { PollComposer } from "@/components/poll-composer";
import { MediaAttachments } from "@/components/media-attachements";
import { SchedulePicker } from "@/components/schedule-picker";
import { PostToolbar } from "@/components/post-toolbar";
import { VoiceRecorderModal } from "@/components/VoiceRecorderModal";
import { MentionDropdown } from "@/components/mention-dropdown";

export function PostComposer({
  onClose,
  onPosted,
  allowDraft,
  initialMode = "post",
  initialScheduling = false,
  initialFiles,
  initialText,
  framed = true,
}: {
  onClose: () => void;
  onPosted?: () => void;
  /** Opt-in: shows a "Save draft" button alongside Cancel/Post. Real now —
   *  CreateContent got a `published` field (confirmed from content-mgt's
   *  updated swagger), so a draft is just a normal POST contents with
   *  `published: false` and no `scheduledFor`, same as any other post. No
   *  local-only state needed on this end; the caller re-fetches its own
   *  drafts list from `GET contents?published=false` the same way it does
   *  everything else. */
  allowDraft?: boolean;
  initialMode?: "post" | "poll";
  /** Open with "schedule for later" already switched on. */
  initialScheduling?: boolean;
  /** Files already picked before this composer existed — see the note above. */
  initialFiles?: File[];
  /** Pre-fills the caption — e.g. reopening a saved draft. */
  initialText?: string;
  /** false inside a container that already supplies the card chrome (e.g. a
   *  modal) — see the note above. Defaults to true. */
  framed?: boolean;
}) {
  const notify = useNotify();
  const invalidate = useInvalidateContent();
  const { userObject } = useAppSelector((s: RootState) => s.auth);
  const { data: myProfile } = useFetchProfile(userObject);
  const myProfileImageUrl = (myProfile as { data?: { profileImageUrl?: string } } | undefined)
    ?.data?.profileImageUrl;

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [mode, setMode] = useState<"post" | "poll">(initialMode);
  const [text, setText] = useState(initialText ?? "");
  const [recorderOpen, setRecorderOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [scheduling, setScheduling] = useState(initialScheduling);
  const [eventDate, setEventDate] = useState(""); // "YYYY-MM-DD", local
  const [eventTime, setEventTime] = useState(""); // "HH:mm", local
  // Real fields on CreateContent (confirmed from content-mgt's swagger
  // docs): accessType: FREE | PAID, plus coinPrice: number for PAID posts —
  // the backend team confirmed PPV unlock reuses this same create-post
  // endpoint, just with accessType "PAID" and a coin rate set. PostCard
  // already gates locked content on accessType and shows an "Unlock · N
  // coins" button whenever a post carries a price; this is the write side
  // that actually sets one.
  const [accessType, setAccessType] = useState<"FREE" | "PAID">("FREE");
  const [coinPrice, setCoinPrice] = useState("");
  const { files, addFiles, removeFile, clear, totalMB } = useFileQueue();
  // Set synchronously right before a draft mutate() call and read back in
  // the mutation's own callbacks — a ref rather than state so there's no
  // render lag between "this submit is a draft" and the request landing.
  const draftSubmitRef = useRef(false);

  // Meant to run once, on mount — this composer is only ever created fresh
  // (the feed unmounts it entirely by rendering the compact card again), so
  // there's no risk of re-adding the same files on a later re-render.
  // BUT: React 18 StrictMode (on in this app's main.tsx) deliberately
  // double-invokes a fresh mount's effects in dev, and addFiles() appends
  // rather than replacing — so without a guard, StrictMode's second pass
  // appended the same initialFiles a second time, attaching every picked
  // video/photo twice. The ref survives both passes (same component
  // instance, state isn't reset between them), so it's what actually makes
  // this idempotent instead of the empty dependency array alone.
  const initialFilesAddedRef = useRef(false);
  useEffect(() => {
    if (initialFilesAddedRef.current) return;
    initialFilesAddedRef.current = true;
    if (initialFiles?.length) addFiles(initialFiles);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { mentionableUsers, isLoading: mentionUsersLoading } =
    useMentionUsers();
  const {
    mentionQuery,
    filteredUsers,
    highlightedIndex,
    dropdownPos,
    handleTextareaChange,
    handleKeyDown,
    pickMention,
    closeMentionDropdown,
    mentionIds,
  } = useMentions(textareaRef, mentionableUsers);

  const {
    uploadFiles,
    isUploading,
    reset: resetUpload,
  } = useUploadFiles({
    usid: userObject?.usid,
    onError: (error: any) => notify.error(error?.message || "Upload failed"),
  });

  const createPost = useCustomMutation({
    endpoint: "contents",
    onSuccessCallback: () => {
      invalidate();
      setText("");
      clear();
      resetUpload();
      onPosted?.();
      onClose();
    },
    successMessage: () =>
      draftSubmitRef.current
        ? "Saved as draft"
        : scheduling
          ? "Post scheduled"
          : "Post added successfully",
    onError: (err: any) =>
      notify.error(err?.response?.data?.message || "An error occurred"),
  });

  const busy = createPost.isPending || isUploading;
  const scheduleReady = !scheduling || (!!eventDate && !!eventTime);
  const coinPriceNum = Number(coinPrice);
  const coinPriceReady =
    accessType !== "PAID" ||
    (coinPrice.trim() !== "" && Number.isFinite(coinPriceNum) && coinPriceNum > 0);
  const canPost =
    (text.trim().length > 0 || files.length > 0) &&
    scheduleReady &&
    coinPriceReady &&
    !busy;

  const submit = async (opts?: { asDraft?: boolean }) => {
    const asDraft = !!opts?.asDraft;
    if (!text.trim() && files.length === 0) {
      notify.error("Post message or media is required");
      return;
    }
    if (busy) return;

    if (accessType === "PAID" && !asDraft && !coinPriceReady) {
      notify.error("Set a coin price for viewers to unlock this post");
      return;
    }

    let scheduledFor: string | null = null;
    if (scheduling && !asDraft) {
      if (!eventDate || !eventTime) {
        notify.error("Pick a date and time for your scheduled post");
        return;
      }
      if (!isFuture(eventDate, eventTime)) {
        notify.error("Scheduled time must be in the future");
        return;
      }
      scheduledFor = combineDateAndTimeToISO(eventDate, eventTime);
    }

    draftSubmitRef.current = asDraft;

    const base = {
      message: text.trim(),
      mentions: mentionIds,
      scheduledFor,
      accessType,
      coinPrice: accessType === "PAID" ? coinPriceNum : undefined,
      // Real field on CreateContent. A draft is published:false with no
      // scheduledFor; a scheduled post is published:false WITH one (the
      // backend presumably flips it true once that time arrives, matching
      // how `GET contents?published=` already splits scheduled from live);
      // a normal post is published:true right away.
      published: asDraft ? false : !scheduling,
    };
    if (files.length === 0) {
      createPost.mutate({ ...base, mediaFiles: [] });
      return;
    }
    try {
      const mediaLinks = await uploadFiles(files);
      createPost.mutate({
        ...base,
        mediaFiles: mediaLinks,
        mediaType: getMediaType(files),
      });
    } catch (error) {
      console.error("Upload failed:", error); // useUploadFiles' onError already told the user
    }
  };

  const handleRecordingComplete = (blob: Blob) => {
    // Name the file after what the browser actually recorded (Safari makes mp4).
    const ext = blob.type.includes("mp4")
      ? "m4a"
      : blob.type.includes("ogg")
        ? "ogg"
        : "webm";
    addFiles([
      new File([blob], `voice-note-${Date.now()}.${ext}`, { type: blob.type }),
    ]);
    notify.success("Voice note added successfully");
  };

  // ── Poll mode: the old box swapped itself for the poll form ────────────────
  // NOTE: PollComposer hasn't been given the same `framed` treatment yet — if
  // you open this inside a modal and switch to Poll, it may show its own card
  // nested in the modal's. Share its current content and I'll fix it the
  // same way.
  if (mode === "poll") {
    return (
      <PollComposer
        onClose={() => setMode("post")}
        onPosted={() => {
          onPosted?.();
          onClose();
        }}
      />
    );
  }

  return (
    <div
      className={framed ? "card col gap12" : "col gap12"}
      style={{
        padding: framed ? 16 : 0,
        outline: dragging ? "2px solid var(--blue-ink)" : undefined,
        outlineOffset: -2,
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        addFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <div className="row gap12" style={{ alignItems: "flex-start" }}>
        <Avatar name="You" src={myProfileImageUrl} size={40} initialsOnly />
        <div className="grow" style={{ position: "relative" }}>
          <textarea
            ref={textareaRef}
            className="input"
            placeholder="Share something with your fans…"
            rows={4}
            autoFocus
            value={text}
            style={{ resize: "none", width: "100%" }}
            onChange={(e) => {
              setText(e.target.value);
              handleTextareaChange(
                e.target.value,
                e.target.selectionStart ?? 0,
              );
            }}
            onKeyDown={(e) => {
              handleKeyDown(e, text, setText); // handles Enter/Tab/arrows while the mention list is open
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
          />
          {mentionQuery !== null && (
            <MentionDropdown
              candidates={filteredUsers}
              isLoading={mentionUsersLoading}
              highlightedIndex={highlightedIndex}
              position={dropdownPos}
              onSelect={(user) => pickMention(user, text, setText)}
              onClose={closeMentionDropdown}
            />
          )}
        </div>
      </div>

      <div style={{ paddingLeft: 52 }}>
        <MediaAttachments
          files={files}
          onRemove={removeFile}
          totalMB={totalMB}
          maxMB={50}
        />
      </div>

      {scheduling && (
        <div className="col gap8" style={{ paddingLeft: 52 }}>
          <div className="row between">
            <span className="up muted">Schedule for later</span>
            <button
              type="button"
              className="muted t12"
              onClick={() => setScheduling(false)}
            >
              Post now instead
            </button>
          </div>
          <SchedulePicker
            date={eventDate}
            time={eventTime}
            onDateChange={setEventDate}
            onTimeChange={setEventTime}
          />
          <span className="muted t12">
            {eventDate && eventTime
              ? `Publishes ${formatScheduleDate(eventDate)} at ${formatScheduleTime(eventTime)} · ${userTimeZone()}`
              : `Times are in your local timezone (${userTimeZone()})`}
          </span>
        </div>
      )}

      {/* Was aria-label only — invisible to a sighted user, so this whole
          control (the one place to actually set a post as subscribers-only)
          read as two unlabeled chips with no context, easy to miss
          entirely. Visible label added, matching the "Schedule for later"
          section's own up/muted caption style above. */}
      <div style={{ paddingLeft: 52, marginBottom: 6 }}>
        <span className="up muted" style={{ display: "block", marginBottom: 6 }}>
          Who can see this post
        </span>
        <div
          className="row gap8"
          role="radiogroup"
          aria-label="Who can see this post"
        >
          {(["FREE", "PAID"] as const).map((t) => (
            <button
              key={t}
              type="button"
              className={"tag" + (accessType === t ? " on" : "")}
              style={{ cursor: "pointer" }}
              role="radio"
              aria-checked={accessType === t}
              onClick={() => setAccessType(t)}
            >
              {t === "FREE" ? "Free" : "Pay-per-view"}
            </button>
          ))}
        </div>
        {accessType === "PAID" && (
          <div className="row gap8" style={{ marginTop: 8, alignItems: "center" }}>
            <Icon n="coin" s={16} c="var(--amber-ink)" />
            <input
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              className="input"
              style={{ maxWidth: 140 }}
              placeholder="Coin price"
              aria-label="Coin price to unlock this post"
              value={coinPrice}
              onChange={(e) => setCoinPrice(e.target.value)}
            />
            <span className="muted t12">coins to unlock</span>
          </div>
        )}
      </div>

      {/* The toolbar's 4 icons plus up to 3 text buttons (allowDraft adds a
          third) never wrapped and had no mobile override — on a narrow
          composer card (studio/content.tsx embeds it at full card width)
          that's a real overflow/clip risk. `wrap` plus a row gap lets the
          button group drop to its own line instead. */}
      <div className="row between wrap" style={{ rowGap: 10 }}>
        <PostToolbar
          onFilesSelected={addFiles}
          ifPoll
          ifRecord
          ifSchedule
          scheduleActive={scheduling}
          onStartPoll={() => setMode("poll")}
          onRecordClick={() => setRecorderOpen(true)}
          onToggleSchedule={() => setScheduling((v) => !v)}
        />
        <div className="row gap10">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
          >
            Cancel
          </button>
          {allowDraft && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={!canPost}
              onClick={() => submit({ asDraft: true })}
            >
              {busy && draftSubmitRef.current ? "Saving…" : "Save draft"}
            </button>
          )}
          <button
            type="button"
            className="btn btn-blue btn-sm"
            disabled={!canPost}
            onClick={() => submit()}
          >
            {busy && !draftSubmitRef.current
              ? scheduling
                ? "Scheduling…"
                : "Posting…"
              : scheduling
                ? "Schedule post"
                : "Post"}
          </button>
        </div>
      </div>

      <VoiceRecorderModal
        isOpen={recorderOpen}
        onClose={() => setRecorderOpen(false)}
        onRecordingComplete={handleRecordingComplete}
      />
    </div>
  );
}
