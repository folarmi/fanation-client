// import { useEffect, useRef, useState } from "react";
// import { CREATORS, REPORT_REASONS, useAppStore } from "@/lib/core";
// import type { Creator, PollOpt, Post } from "@/lib/core";
// import {
//   Avatar,
//   Icon,
//   Photo,
//   SIZES,
//   Verified,
//   mediaFor,
//   myMediaFor,
//   poolFor,
// } from "@/lib/ui";
// import { LinkRow } from "@/components/settings-nav";
// import { useLogout } from "@/hooks/auth/use-logout";
// import { useNavigate } from "react-router-dom";

// /** Global modal host — open from anywhere via store.openModal(type, data). */
// export function ModalHost() {
//   const modal = useAppStore((s) => s.modal);
//   const close = useAppStore((s) => s.closeModal);

//   /* Read through a ref so the listener is registered once and never churns. */
//   const open = useRef(false);
//   open.current = !!modal;
//   useEffect(() => {
//     /* Escape must not touch the store when no modal is open.
//      *
//      * This host mounts in the app layout, so its listener is on `window`
//      * before any page's. `closeModal()` writes `{ modal: null }`, which is a
//      * new state object even when nothing changed, so every component that
//      * subscribes to the whole store re-renders. Escape is a discrete input
//      * event, so React flushes that re-render *synchronously, inside the
//      * dispatch* — and any listener a re-rendering component removes in its
//      * effect cleanup is dropped from the live dispatch before it runs.
//      *
//      * That is exactly how the story viewer lost its own Escape: it registered
//      * after this one, and this handler's pointless store write unmounted its
//      * listener mid-flight. Guarding on `open` keeps the store untouched, so
//      * every later Escape listener on the page still fires. */
//     const h = (e: KeyboardEvent) => {
//       if (e.key === "Escape" && open.current) close();
//     };
//     window.addEventListener("keydown", h);
//     return () => window.removeEventListener("keydown", h);
//   }, [close]);
//   if (!modal) return null;
//   const M: Record<string, React.ReactNode> = {
//     subscribe: <SubscribeModal c={modal.d as Creator} />,
//     coins: <CoinsModal />,
//     gift: <GiftModal c={modal.d as Creator} />,
//     ppv: <PpvModal p={modal.d as Post} />,
//     tip: <TipModal c={modal.d as Creator} />,
//     report: <ReportModal p={modal.d as Post} />,
//     compose: (
//       <ComposeModal
//         defaultVis={typeof modal.d === "string" ? modal.d : undefined}
//       />
//     ),
//     payout: <PayoutModal />,
//     paidmsg: <PaidMsgModal />,
//     logout: <LogoutModal />,
//     chatinfo: <ChatInfoModal c={modal.d as Creator} />,
//   };
//   const body = M[modal.t];
//   if (!body) return null;
//   return (
//     <div className="overlay" onClick={close}>
//       <div className="modal" onClick={(e) => e.stopPropagation()}>
//         {body}
//       </div>
//     </div>
//   );
// }

// function SubscribeModal({ c = CREATORS[0] }: { c?: Creator }) {
//   const { subscribe, closeModal } = useAppStore();
//   const [sel, setSel] = useState(0);
//   const plans: Array<[string, string, string]> = [
//     ["1 month", `$${c.price}/mo`, ""],
//     ["3 months", `$${Math.round(c.price * 2.5)}`, "Save 17%"],
//     ["12 months", `$${Math.round(c.price * 9.2)}`, "Save 24%"],
//   ];
//   return (
//     <>
//       <div className="row gap12" style={{ marginBottom: 16 }}>
//         <Avatar name={c.name} size={48} />
//         <div className="col">
//           <div className="row gap6 b7 uname">
//             {c.name} {c.v && <Verified s={14} />}
//           </div>
//           <div className="muted t13">@{c.handle}</div>
//         </div>
//       </div>
//       <div className="b7 t18" style={{ marginBottom: 10 }}>
//         Choose your plan
//       </div>
//       {plans.map((b, i) => (
//         <div
//           key={i}
//           onClick={() => setSel(i)}
//           className="row between hair"
//           style={{
//             padding: "13px 15px",
//             borderRadius: 12,
//             marginBottom: 9,
//             cursor: "pointer",
//             borderColor: sel === i ? "var(--blue-ink)" : "var(--line)",
//             background: sel === i ? "rgba(37,153,246,.07)" : "",
//           }}
//         >
//           <div className="row gap10">
//             <input
//               type="radio"
//               checked={sel === i}
//               onChange={() => setSel(i)}
//             />
//             <span className="b6">{b[0]}</span>
//           </div>
//           <div className="row gap8">
//             <span className="blue b7">{b[1]}</span>
//             {b[2] && <span className="chip-mint">{b[2]}</span>}
//           </div>
//         </div>
//       ))}
//       <button
//         className="btn btn-blue btn-block"
//         style={{ marginTop: 6 }}
//         onClick={() => {
//           subscribe(c.handle);
//           closeModal();
//         }}
//       >
//         Subscribe · {plans[sel][1]}
//       </button>
//       <div className="row center muted2 t12" style={{ marginTop: 10 }}>
//         Cancel anytime · Secured by Paystack
//       </div>
//     </>
//   );
// }

// const PACKS: Array<[number, string]> = [
//   [500, "$5"],
//   [1200, "$10"],
//   [2600, "$20"],
//   [7000, "$49"],
// ];

// function CoinsModal() {
//   const { coins, buyCoins, closeModal } = useAppStore();
//   const [sel, setSel] = useState(2);
//   return (
//     <>
//       <div className="b7 t20" style={{ marginBottom: 4 }}>
//         Buy coins
//       </div>
//       <div className="muted t13" style={{ marginBottom: 8 }}>
//         Coins power gifts, tips, and PPV unlocks.
//       </div>
//       <div className="row between muted t13" style={{ marginBottom: 14 }}>
//         <span>Current balance</span>
//         <span className="amber b7">{coins.toLocaleString()} coins</span>
//       </div>
//       <div className="grid g2 gap10" style={{ marginBottom: 16 }}>
//         {PACKS.map((p, i) => (
//           <div
//             key={i}
//             onClick={() => setSel(i)}
//             className="card col center gap4"
//             style={{
//               padding: 16,
//               cursor: "pointer",
//               borderColor: sel === i ? "var(--amber)" : "var(--line)",
//               background: sel === i ? "rgba(252,164,75,.06)" : "",
//             }}
//           >
//             <span className="chip-coin">
//               <Icon n="coin" s={14} />
//               {p[0].toLocaleString()}
//             </span>
//             <span className="b7 t18">{p[1]}</span>
//           </div>
//         ))}
//       </div>
//       <button
//         className="btn btn-coin btn-block"
//         onClick={() => {
//           buyCoins(PACKS[sel][0], PACKS[sel][1]);
//           closeModal();
//         }}
//       >
//         Pay {PACKS[sel][1]}.00 · get {PACKS[sel][0].toLocaleString()} coins
//       </button>
//       <div className="row center muted2 t12" style={{ marginTop: 10 }}>
//         Charged to Visa ·· 6411 via Paystack
//       </div>
//     </>
//   );
// }

// const GIFTS: Array<[string, number]> = [
//   ["🌹", 50],
//   ["🎁", 200],
//   ["💎", 500],
//   ["👑", 1000],
//   ["🔥", 20],
//   ["⭐", 100],
//   ["🚀", 750],
//   ["💰", 500],
// ];

// function GiftModal({ c = CREATORS[0] }: { c?: Creator }) {
//   const { coins, spend, toast, closeModal, openModal } = useAppStore();
//   const [sel, setSel] = useState(1);
//   return (
//     <>
//       <div className="b7 t20" style={{ marginBottom: 4 }}>
//         Send a gift
//       </div>
//       <div className="muted t13" style={{ marginBottom: 14 }}>
//         to {c.name} — they receive 80% of coin value.
//       </div>
//       <div className="grid g4 gap10" style={{ marginBottom: 14 }}>
//         {GIFTS.map((g, i) => (
//           <div
//             key={i}
//             onClick={() => setSel(i)}
//             className="card col center gap4"
//             style={{
//               padding: "14px 4px",
//               cursor: "pointer",
//               borderColor: sel === i ? "var(--amber)" : "var(--line)",
//             }}
//           >
//             <span style={{ fontSize: 22 }}>{g[0]}</span>
//             <span className="chip-coin" style={{ padding: "2px 7px" }}>
//               {g[1]}
//             </span>
//           </div>
//         ))}
//       </div>
//       <div className="row between muted t13" style={{ marginBottom: 12 }}>
//         <span>Your balance</span>
//         <span className="amber b7">{coins.toLocaleString()} coins</span>
//       </div>
//       <button
//         className="btn btn-grad btn-block"
//         onClick={() => {
//           const ok = spend(
//             GIFTS[sel][1],
//             `Gift ${GIFTS[sel][0]} to @${c.handle}`,
//           );
//           closeModal();
//           if (ok) toast(`Gift ${GIFTS[sel][0]} sent to @${c.handle}`, "ok");
//           else openModal("coins");
//         }}
//       >
//         Send gift · {GIFTS[sel][1]} coins
//       </button>
//     </>
//   );
// }

// function PpvModal({ p }: { p: Post }) {
//   const { coins, unlockPost, closeModal, openModal } = useAppStore();
//   const price = p?.price ?? 150;
//   const short = coins < price;
//   return (
//     <div className="col center" style={{ gap: 12, textAlign: "center" }}>
//       <div
//         className="feature-ic"
//         style={{ background: "rgba(37,153,246,.16)" }}
//       >
//         <Icon n="lock" c="var(--blueL-ink)" />
//       </div>
//       <div className="b7 t20">Unlock this content</div>
//       <div className="muted t14">
//         Pay {price} coins to permanently unlock this drop
//         {p?.who ? ` from ${p.who}` : ""}.
//       </div>
//       <div
//         className="row between hair wfull"
//         style={{ padding: "12px 14px", borderRadius: 12 }}
//       >
//         <span className="muted t13">Your balance</span>
//         <span className={"b7 " + (short ? "coral" : "amber")}>
//           {coins.toLocaleString()} coins
//         </span>
//       </div>
//       {short && (
//         <div className="t13 coral">
//           You need {(price - coins).toLocaleString()} more coins.
//         </div>
//       )}
//       <button
//         className="btn btn-blue btn-block"
//         onClick={() => {
//           if (short) {
//             closeModal();
//             openModal("coins");
//           } else {
//             unlockPost(p);
//             closeModal();
//           }
//         }}
//       >
//         {short ? "Top up & unlock" : `Unlock for ${price} coins`}
//       </button>
//     </div>
//   );
// }

// function TipModal({ c = CREATORS[0] }: { c?: Creator }) {
//   const { tipUsd, closeModal } = useAppStore();
//   const [sel, setSel] = useState(1);
//   const TIPS = [5, 10, 25, 50, 100, 200];
//   return (
//     <>
//       <div className="b7 t20" style={{ marginBottom: 4 }}>
//         Send a tip
//       </div>
//       <div className="muted t13" style={{ marginBottom: 14 }}>
//         to {c.name} · billed to your card.
//       </div>
//       <div className="grid g3 gap10" style={{ marginBottom: 14 }}>
//         {TIPS.map((v, i) => (
//           <div
//             key={i}
//             onClick={() => setSel(i)}
//             className="card row center"
//             style={{
//               padding: "14px 4px",
//               cursor: "pointer",
//               borderColor: sel === i ? "var(--mint)" : "var(--line)",
//             }}
//           >
//             <span className="b7 t18 mint">${v}</span>
//           </div>
//         ))}
//       </div>
//       <button
//         className="btn btn-grad btn-block"
//         onClick={() => {
//           tipUsd(TIPS[sel], c.handle);
//           closeModal();
//         }}
//       >
//         Send ${TIPS[sel]} tip
//       </button>
//     </>
//   );
// }

// function ReportModal({ p }: { p: Post }) {
//   const { report, closeModal } = useAppStore();
//   const [sel, setSel] = useState<number | null>(null);
//   return (
//     <>
//       <div className="row between" style={{ marginBottom: 6 }}>
//         <div className="b7 t20">Report this post</div>
//         <button className="muted" onClick={closeModal}>
//           <Icon n="x" s={18} />
//         </button>
//       </div>
//       <div className="muted t13" style={{ marginBottom: 14 }}>
//         Your report is anonymous. @{p?.h} won&apos;t know who reported.
//       </div>
//       <div className="col gap6" style={{ marginBottom: 12 }}>
//         {REPORT_REASONS.map((r, i) => (
//           <label
//             key={i}
//             className="row gap10 hair t13 b6"
//             onClick={() => setSel(i)}
//             style={{
//               padding: "10px 12px",
//               borderRadius: 10,
//               cursor: "pointer",
//               borderColor: sel === i ? "var(--coral)" : "var(--line)",
//               background: sel === i ? "rgba(243,106,70,.06)" : "",
//             }}
//           >
//             <input
//               type="radio"
//               checked={sel === i}
//               onChange={() => setSel(i)}
//             />
//             {r}
//           </label>
//         ))}
//       </div>
//       <button
//         className="btn btn-red btn-block"
//         disabled={sel == null}
//         onClick={() => {
//           if (sel != null) {
//             report(p.id, REPORT_REASONS[sel]);
//             closeModal();
//           }
//         }}
//       >
//         Submit report
//       </button>
//       <div className="row center muted2 t12" style={{ marginTop: 10 }}>
//         False reports may limit your account
//       </div>
//     </>
//   );
// }

// function ComposeModal({ defaultVis }: { defaultVis?: string }) {
//   const { addPost, closeModal } = useAppStore();
//   const [cap, setCap] = useState("");
//   const [vis, setVis] = useState(defaultVis || "Everyone");
//   const [media, setMedia] = useState(false);
//   const [pollOn, setPollOn] = useState(false);
//   const [p1, setP1] = useState("");
//   const [p2, setP2] = useState("");
//   const [when, setWhen] = useState<string | null>(null);
//   const [price, setPrice] = useState("150");
//   const can = cap.trim().length > 0 || media;
//   const pollOk = !pollOn || (p1.trim() && p2.trim());
//   const poll: PollOpt[] | undefined =
//     pollOn && p1.trim() && p2.trim()
//       ? [
//           { label: p1.trim(), pct: 50 },
//           { label: p2.trim(), pct: 50 },
//         ]
//       : undefined;
//   return (
//     <>
//       <div className="row between" style={{ marginBottom: 14 }}>
//         <div className="b7 t20">Create post</div>
//         <button className="muted" onClick={closeModal}>
//           <Icon n="x" s={18} />
//         </button>
//       </div>
//       <div className="row gap12" style={{ marginBottom: 12 }}>
//         <Avatar name="You" size={40} />
//         <div className="col">
//           <div className="b6 t14 uname">You</div>
//           <div className="muted t12">Posting as @yourhandle</div>
//         </div>
//       </div>
//       <textarea
//         className="input"
//         rows={3}
//         maxLength={500}
//         placeholder="What's on your mind?"
//         value={cap}
//         onChange={(e) => setCap(e.target.value)}
//         style={{ resize: "none", marginBottom: 4 }}
//       />
//       <div className="row between muted2 t12" style={{ marginBottom: 10 }}>
//         <span />
//         <span>{cap.length}/500</span>
//       </div>
//       <div
//         onClick={() => setMedia(!media)}
//         style={{
//           border: `1px dashed ${media ? "var(--mint-ink)" : "var(--line2)"}`,
//           borderRadius: 14,
//           marginBottom: 14,
//           cursor: "pointer",
//           overflow: "hidden",
//           position: "relative",
//           height: media ? 110 : undefined,
//           padding: media ? 0 : 20,
//         }}
//       >
//         {media ? (
//           <>
//             <Photo
//               sizes={SIZES.modal}
//               src={myMediaFor(1)}
//               seed="composeMedia"
//             />
//             <span
//               className="chip-mint onart"
//               style={{ position: "absolute", top: 8, left: 8, zIndex: 1 }}
//             >
//               <Icon n="check" s={12} />
//               Media attached — click to remove
//             </span>
//           </>
//         ) : (
//           <div className="row center gap8 muted">
//             <Icon n="upload" s={18} />
//             Add photos or video
//           </div>
//         )}
//       </div>
//       {pollOn && (
//         <div className="col gap8" style={{ marginBottom: 12 }}>
//           <input
//             className="input"
//             placeholder="Poll option 1"
//             value={p1}
//             onChange={(e) => setP1(e.target.value)}
//           />
//           <input
//             className="input"
//             placeholder="Poll option 2"
//             value={p2}
//             onChange={(e) => setP2(e.target.value)}
//           />
//         </div>
//       )}
//       <label className="label">Who can see this</label>
//       <div className="row gap8 wrap" style={{ marginBottom: 12 }}>
//         {["Everyone", "Subscribers", "Tier: VIP", "Pay-per-view"].map((v) => (
//           <span
//             key={v}
//             className={"tag" + (vis === v ? " on" : "")}
//             style={{ cursor: "pointer" }}
//             onClick={() => setVis(v)}
//           >
//             {v}
//           </span>
//         ))}
//       </div>
//       {vis === "Pay-per-view" && (
//         <div
//           className="row hair"
//           style={{
//             padding: "0 14px",
//             borderRadius: 14,
//             marginBottom: 12,
//             gap: 8,
//           }}
//         >
//           <Icon n="coin" s={16} c="var(--amber-ink)" />
//           <input
//             className="input"
//             style={{ border: "none", background: "none" }}
//             value={price}
//             onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ""))}
//           />
//           <span className="muted t13">coins to unlock</span>
//         </div>
//       )}
//       <div className="row between">
//         <div className="row gap14">
//           <button
//             className={"row gap6 t13 " + (pollOn ? "blueL" : "muted")}
//             onClick={() => setPollOn(!pollOn)}
//           >
//             <Icon n="chart" s={16} />
//             Poll
//           </button>
//           <button
//             className={"row gap6 t13 " + (when ? "amber" : "muted")}
//             onClick={() => setWhen(when ? null : "Tomorrow · 9am")}
//           >
//             <Icon n="cal" s={15} />
//             {when || "Schedule"}
//           </button>
//         </div>
//         <button
//           className="btn btn-blue"
//           disabled={!can || !pollOk}
//           onClick={() => {
//             addPost({
//               text: cap.trim(),
//               media,
//               poll,
//               vis,
//               when,
//               price: Number(price) || 150,
//             });
//             closeModal();
//           }}
//         >
//           {when ? "Schedule" : "Post"}
//         </button>
//       </div>
//       {!can && (
//         <div className="muted2 t12" style={{ marginTop: 8 }}>
//           Write a caption or attach media to post.
//         </div>
//       )}
//     </>
//   );
// }

// function PayoutModal() {
//   const { payoutError, requestPayout, closeModal, toast } = useAppStore();
//   const [amt] = useState("4280");
//   const n = parseInt(amt || "0", 10);
//   const err = payoutError(n);
//   return (
//     <>
//       <div className="b7 t20" style={{ marginBottom: 4 }}>
//         Withdraw earnings
//       </div>
//       {err && (
//         <div className="coral t12" style={{ marginBottom: 10 }}>
//           {err}
//         </div>
//       )}
//       <div
//         className="row between hair"
//         style={{ padding: "12px 14px", borderRadius: 12, marginTop: 8 }}
//       >
//         <div className="row gap10">
//           <Icon n="wallet" s={18} />
//           <span className="t14 b6">GTBank ·· 4021</span>
//         </div>
//         <span className="chip-mint">Default</span>
//       </div>
//       <button
//         className="btn btn-ghost btn-block btn-sm"
//         style={{ margin: "8px 0 16px" }}
//         onClick={() =>
//           toast(
//             "Bank/card form opens here — details are tokenised, we never store them",
//           )
//         }
//       >
//         <Icon n="plus" s={15} />
//         Add withdrawal method
//       </button>
//       <button
//         className="btn btn-grad btn-block"
//         disabled={!!err}
//         onClick={() => {
//           requestPayout(n);
//           closeModal();
//         }}
//       >
//         Withdraw ${n.toLocaleString()}.00
//       </button>
//       <div className="row center muted2 t12" style={{ marginTop: 10 }}>
//         Payouts over $10,000 require an extra compliance review
//       </div>
//     </>
//   );
// }

// function PaidMsgModal({ threadKey }: { threadKey: string }) {
//   const { coins, unlockDm, closeModal, openModal } = useAppStore();
//   const short = coins < 200;
//   return (
//     <div className="col center" style={{ gap: 12, textAlign: "center" }}>
//       <div
//         className="feature-ic"
//         style={{ background: "rgba(252,164,75,.16)" }}
//       >
//         <Icon n="lock" c="var(--amber-ink)" />
//       </div>
//       <div className="b7 t20">Unlock this message</div>
//       <div className="muted t14">
//         Pay 200 coins to view this locked message and its media.
//       </div>
//       <div
//         className="row between hair wfull"
//         style={{ padding: "12px 14px", borderRadius: 12 }}
//       >
//         <span className="muted t13">Your balance</span>
//         <span className={"b7 " + (short ? "coral" : "amber")}>
//           {coins.toLocaleString()} coins
//         </span>
//       </div>
//       <button
//         className="btn btn-grad btn-block"
//         onClick={() => {
//           if (short) {
//             closeModal();
//             openModal("coins");
//           } else {
//             unlockDm(threadKey);
//             closeModal();
//           }
//         }}
//       >
//         {short ? "Top up & unlock" : "Unlock · 200 coins"}
//       </button>
//     </div>
//   );
// }

// function LogoutModal() {
//   const { closeModal } = useAppStore();

//   const handleLogout = useLogout();
//   return (
//     <div className="col center" style={{ gap: 12, textAlign: "center" }}>
//       <div
//         className="feature-ic"
//         style={{ background: "rgba(243,106,70,.14)" }}
//       >
//         <Icon n="logout" c="var(--coral-ink)" />
//       </div>
//       <div className="b7 t20">Log out?</div>
//       <div className="muted t14">
//         You&apos;ll need to sign back in to access your account.
//       </div>
//       <div className="row gap10 wfull">
//         <button className="btn btn-ghost grow" onClick={closeModal}>
//           Cancel
//         </button>
//         <button
//           className="btn btn-red grow"
//           onClick={() => {
//             handleLogout();
//             closeModal();
//           }}
//         >
//           Log out
//         </button>
//       </div>
//     </div>
//   );
// }

// /** The panel behind tapping a conversation's header — everything X's own chat-info
//     screen shows (avatar, name, a row of quick actions) minus the two actions this
//     app has no calling feature for. The live ring mirrors the one live creators
//     already wear on their stage thumbnail (D-live-stream), so a subscriber can tell
//     from the avatar alone whether this person is on air right now. */
// function ChatInfoModal({ c = CREATORS[0] }: { c?: Creator }) {
//   const navigate = useNavigate();
//   const { closeModal, block, openModal, toast } = useAppStore();
//   const goLive = () => {
//     closeModal();
//     navigate(`/live/${c.handle}`);
//   };
//   return (
//     <div className="col gap16">
//       <div className="col center" style={{ gap: 4, textAlign: "center" }}>
//         <Avatar
//           name={c.name}
//           size={88}
//           ring={c.live ? "var(--coral)" : undefined}
//           onClick={c.live ? goLive : undefined}
//         />
//         <div className="b7 t20 row gap6" style={{ marginTop: 10 }}>
//           {c.name} <Verified s={15} />
//         </div>
//         <div className="muted t14">
//           @{c.handle}
//           {c.live && <span className="coral"> · Live now</span>}
//         </div>
//         <div className="row gap16" style={{ marginTop: 14 }}>
//           <button
//             className="col center gap6"
//             onClick={() => {
//               closeModal();
//               navigate(`/creator/${c.handle}`);
//             }}
//           >
//             <span className="feature-ic" style={{ background: "var(--fill)" }}>
//               <Icon n="user" s={18} solid />
//             </span>
//             <span className="t12 muted">Profile</span>
//           </button>
//           <button
//             className="col center gap6"
//             onClick={() => {
//               closeModal();
//               openModal("tip", c);
//             }}
//           >
//             <span className="feature-ic" style={{ background: "var(--fill)" }}>
//               <Icon n="dollar" s={18} solid />
//             </span>
//             <span className="t12 muted">Tip</span>
//           </button>
//         </div>
//       </div>
//       <div className="card" style={{ padding: 0, overflow: "hidden" }}>
//         <LinkRow
//           label="Mute conversation"
//           onClick={() => toast("Conversation muted")}
//         />
//         <hr className="divider" />
//         <LinkRow
//           label="Report conversation"
//           danger
//           onClick={() =>
//             toast("Report submitted — Trust & Safety will review", "ok")
//           }
//         />
//         <hr className="divider" />
//         <LinkRow
//           label={`Block @${c.handle}`}
//           danger
//           onClick={() => {
//             closeModal();
//             block(c.handle);
//           }}
//         />
//       </div>
//       <div>
//         <div className="up muted" style={{ marginBottom: 10 }}>
//           Shared media
//         </div>
//         <div className="row gap8">
//           {[0, 1, 2].map((i) => (
//             <div
//               key={i}
//               style={{
//                 width: 84,
//                 height: 84,
//                 borderRadius: 10,
//                 overflow: "hidden",
//                 position: "relative",
//                 flex: "none",
//               }}
//             >
//               <Photo
//                 sizes="84px"
//                 src={mediaFor(poolFor(c.handle), i)}
//                 seed={`ci${c.id}${i}`}
//               />
//             </div>
//           ))}
//         </div>
//       </div>
//     </div>
//   );
// }

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CREATORS,
  useAppStore,
  formatPrice,
  toUsd,
  toLocalAmount,
  EXCHANGE_RATES,
  SUPPORTED_CURRENCIES,
} from "@/lib/core";
import type { Creator, Post } from "@/lib/core";
import { Avatar, Icon, Photo, Verified, mediaFor, poolFor } from "@/lib/ui";
import { LinkRow } from "@/components/settings-nav";
import { useLogout } from "@/hooks/auth/use-logout";
import { PostComposer } from "@/components/post-composer";
import { StoryComposer } from "@/components/story-composer";
import { useCustomMutation } from "@/hooks/api/use-api";
import type { FeedPost } from "@/lib/adapters/content";
import { useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import {
  useAddPreferences,
  useFetchAllPreferences,
  useFetchMyPreferences,
  useFetchProfile,
  useRemovePreferences,
} from "@/hooks/apiHooks";
import {
  PAYMENT_CURRENCY,
  useCheckoutPayment,
  useCoinBalance,
  useCoinRates,
  useCoinTransfer,
  useCurrencyChangeStatus,
  useInvalidateCurrencyChange,
  useInvalidateWithdrawals,
  usePaymentQuote,
  useWallet,
  verifyPass,
  requestWithdrawal,
  requestCurrencyChange,
  cancelCurrencyChange,
} from "@/hooks/useFinance";
import api from "@/services/axios";
import { formatMoney } from "@/utils/helper";
import { useUnlockContent } from "@/hooks/useContentInteractions";

const MODAL_LABELS: Record<string, string> = {
  subscribe: "Subscribe",
  coins: "Buy coins",
  gift: "Send a gift",
  ppv: "Unlock content",
  tip: "Send a tip",
  report: "Report post",
  compose: "Create post",
  storyCompose: "Add to your story",
  payout: "Withdraw earnings",
  deposit: "Fund wallet",
  walletCurrencyChange: "Wallet currency",
  paidmsg: "Unlock message",
  logout: "Log out",
  chatinfo: "Chat info",
  preferences: "Set your interests",
};

const FOCUSABLE =
  'button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Global modal host — open from anywhere via store.openModal(type, data). */
export function ModalHost() {
  const modal = useAppStore((s) => s.modal);
  const close = useAppStore((s) => s.closeModal);
  const dialogRef = useRef<HTMLDivElement>(null);
  const prevFocus = useRef<Element | null>(null);
  /* Read through a ref so the listener is registered once and never churns. */
  const open = useRef(false);
  open.current = !!modal;

  /* Save the element that had focus before opening, then move focus into the
     dialog. Restore it when the modal closes so the user lands back where
     they were — the trigger button, for example. */
  useEffect(() => {
    if (modal) {
      prevFocus.current = document.activeElement;
      const raf = requestAnimationFrame(() => {
        const first = dialogRef.current?.querySelector<HTMLElement>(FOCUSABLE);
        first?.focus();
      });
      return () => cancelAnimationFrame(raf);
    } else {
      if (prevFocus.current instanceof HTMLElement) prevFocus.current.focus();
      prevFocus.current = null;
    }
  }, [modal]);

  useEffect(() => {
    /* Escape must not touch the store when no modal is open.
     *
     * This host mounts in the app layout, so its listener is on `window`
     * before any page's. `closeModal()` writes `{ modal: null }`, which is a
     * new state object even when nothing changed, so every component that
     * subscribes to the whole store re-renders. Escape is a discrete input
     * event, so React flushes that re-render *synchronously, inside the
     * dispatch* — and any listener a re-rendering component removes in its
     * effect cleanup is dropped from the live dispatch before it runs.
     *
     * That is exactly how the story viewer lost its own Escape: it registered
     * after this one, and this handler's pointless store write unmounted its
     * listener mid-flight. Guarding on `open` keeps the store untouched, so
     * every later Escape listener on the page still fires. */
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open.current) close();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [close]);

  if (!modal) return null;
  const M: Record<string, React.ReactNode> = {
    subscribe: <SubscribeModal target={modal.d as SubscribeTarget} />,
    coins: <CoinsModal />,
    gift: <GiftModal c={modal.d as Creator} />,
    ppv: <PpvModal p={modal.d as Post} />,
    tip: <TipModal c={modal.d as Creator} />,
    report: <ReportModal p={modal.d as FeedPost} />,
    compose: <ComposeModal />,
    storyCompose: <StoryComposeModal />,
    payout: <PayoutModal />,
    deposit: <DepositModal />,
    walletCurrencyChange: <WalletCurrencyChangeModal />,
    paidmsg: <PaidMsgModal />,
    logout: <LogoutModal />,
    chatinfo: <ChatInfoModal c={modal.d as Creator} />,
    preferences: <PreferencesModal />,
  };
  const body = M[modal.t];
  if (!body) return null;

  const WIDE_MODALS = new Set<string>(["preferences"]);

  const trapFocus = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab") return;
    const el = dialogRef.current;
    if (!el) return;
    const focusable = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first) {
        last.focus();
        e.preventDefault();
      }
    } else {
      if (document.activeElement === last) {
        first.focus();
        e.preventDefault();
      }
    }
  };

  return (
    <div className="overlay" onClick={close}>
      <div
        ref={dialogRef}
        className={"modal" + (WIDE_MODALS.has(modal.t) ? " modal-wide" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={MODAL_LABELS[modal.t] ?? "Dialog"}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={trapFocus}
      >
        {body}
      </div>
    </div>
  );
}

/** What creator.tsx/LiveStreamPage.tsx pass in — the real identity + price
 *  (no mock `Creator`, no fabricated multi-month plans: subscriptionType on
 *  the real payments endpoint is BUNDLE/NORMAL/FREE_TRIAL/CAMPAIGN, not a
 *  duration, and the only real price anywhere is CreatorProfile.monthlyFee). */
export interface SubscribeTarget {
  username: string;
  name?: string;
  avatar?: string;
  monthlyFee?: number;
}

// Both now enabled server-side (Paystack live, Monnify sandbox). Flutterwave
// and RevenueCat are real PaymentGateway values too, but Flutterwave isn't
// being rolled out yet and RevenueCat is mobile-IAP-only (see useFinance.ts's
// file header) — neither belongs in this picker.
const PAYMENT_PROVIDERS: { id: "paystack" | "monnify"; label: string }[] = [
  { id: "paystack", label: "Paystack" },
  { id: "monnify", label: "Monnify" },
];

// Restricted to USD/NGN for now (per design direction) — the backend's
// fx-rate system can quote any configured currency, but the "Pay in"
// picker only offers these two until more are rolled out. SUPPORTED_CURRENCIES
// (the full list) is still used elsewhere unrelated to paying — e.g.
// studio/tiers.tsx's creator-set price currency.
const PAY_CURRENCIES: { code: string; flag: string }[] = [
  { code: "USD", flag: "🇺🇸" },
  { code: "NGN", flag: "🇳🇬" },
];

function SubscribeModal({ target }: { target?: SubscribeTarget }) {
  const { closeModal, toast } = useAppStore();
  const queryClient = useQueryClient();
  const { userObject } = useAppSelector((s: RootState) => s.auth);
  const { data: myProfileData } = useFetchProfile(userObject);
  const myUsername = (myProfileData as { data?: { username?: string } } | undefined)
    ?.data?.username;
  const [provider, setProvider] = useState<"paystack" | "monnify">("paystack");
  // The currency the user pays in — independent of the creator's own
  // monthlyFee currency. GET payments/quote converts between them server-
  // side; there's no "list supported currencies" endpoint, so this offers
  // the same static candidate list used for display elsewhere and lets a
  // real quote failure (currency not configured) surface its own error.
  const [currency, setCurrency] = useState(PAYMENT_CURRENCY);
  // CreatorProfile.monthlyFee is a non-optional `number` on the wire (see
  // utils/types.ts) — a creator who hasn't set a price yet sends 0, not a
  // missing field. Treating 0 as "has a real fee" (fee != null alone) let a
  // $0/mo creator slip past the "no price set" branch into the full
  // currency/quote/payment UI below, where GET payments/quote then has
  // nothing to quote and errors out — leaving the modal stuck forever on
  // "Fetching price…" instead of the honest "hasn't set a price yet" message.
  // Disabling the quote call outright for this known case (rather than
  // letting it fire and fail) is what actually prevents that stuck state.
  const fee = target?.monthlyFee;
  const knownNoPrice = fee === 0;
  const {
    data: quoteData,
    isLoading: quoteLoading,
    isError: quoteFailed,
  } = usePaymentQuote(target?.username, currency, undefined, !knownNoPrice);
  const quote = quoteData?.data;

  const { phase, error, pay, reset } = useCheckoutPayment(async (result) => {
    if (!target?.username) return;
    // POST /payments only charges the money — the subscription *record*
    // (what useSubscriptionStatus/subscriptions.tsx actually read) still
    // lives on profile-service's own endpoint. That endpoint now requires a
    // `planPass` query param (confirmed from profile/docs — it's `required`,
    // 400s without it): the same `passCode` finances' payment-verify
    // response returns, proving this subscribe call is actually backed by
    // the payment that just completed. Without a real passCode there is
    // nothing valid to send, so this fails loudly instead of calling an
    // endpoint we already know will reject it.
    if (!result.passCode) {
      toast(
        "Payment succeeded but no verification code was returned — contact support before retrying",
        "err",
      );
      return;
    }
    await api.post(
      `subscriptions/subscribe/${target.username}?planPass=${encodeURIComponent(result.passCode)}`,
    );
    queryClient.invalidateQueries({ queryKey: ["GetSubscriptionsForViewer"] });

    // Best-effort enrichment, not a gate: the subscription above already
    // succeeded regardless of whether this confirms anything. Surfaces the
    // real renewal date (passes/verify's validUntil) instead of nothing.
    let renewalNote = "";
    if (myUsername) {
      try {
        const verified = await verifyPass({
          passCode: result.passCode,
          subscriberUsername: myUsername,
          creatorUsername: target.username,
        });
        const until = verified?.data?.validUntil;
        if (until) renewalNote = ` · renews ${new Date(until).toLocaleDateString()}`;
      } catch {
        // best-effort only
      }
    }

    toast(`Subscribed to @${target.username}${renewalNote}`, "ok");
  });

  if (!target?.username) {
    return (
      <div className="muted t13">
        Couldn&apos;t load this creator&apos;s info — try again in a moment.
      </div>
    );
  }

  // target.monthlyFee is now OPTIONAL and purely cosmetic — a pre-quote
  // display hint for callers that already have it (creator.tsx,
  // LiveStreamPage.tsx fetch the creator's profile anyway). It used to be a
  // hard gate (`fee != null` required before the flow would even try), which
  // meant a caller that didn't already have the creator's profile handy —
  // like post-card.tsx's locked-post "Subscribe" button, which only has
  // {username, name, avatar} — couldn't open a working Subscribe flow at
  // all. The real price now comes entirely from the quote (usePaymentQuote
  // fetches unconditionally off just target.username), so `fee` never gates
  // anything; it only fills the "Monthly subscription" row while the quote
  // is still loading, for the callers that have it to show.
  const busy = phase === "initiating";
  const hasFee = fee != null && fee > 0;
  const quoteResolved = knownNoPrice || (!quoteLoading && !quoteFailed);
  const noPriceSet =
    knownNoPrice ||
    (quoteResolved && !hasFee && (quote?.planAmount ?? 0) <= 0);
  const canPay = !!quote?.payAmount && !!quote?.payCurrency;

  // Codam (backend): webhook settlement lands ~2-10s after checkout,
  // depending on provider traffic — don't block this modal waiting on it.
  // Close as soon as checkout opens; useCheckoutPayment keeps polling in
  // the background and the subscribe-chaining above + its toast still fire
  // whenever that resolves, modal or no modal.
  const startSubscribe = async () => {
    const opened = await pay({
      amount: quote?.payAmount as number,
      currency: quote?.payCurrency as string,
      provider,
      // Confirmed with the backend team: the real purpose values are
      // COIN_PURCHASE, SUBSCRIPTION, DEPOSIT — "SUBSCRIPTION_PAYMENT" (which
      // reads like it should be right, since it's the actual TransactionType
      // enum value a resulting transaction gets) 400s as "Unknown payment
      // purpose." The two are different fields with different vocabularies.
      purpose: "SUBSCRIPTION",
      creatorUsername: target.username,
      subscriptionType: "NORMAL",
    });
    if (opened) {
      toast("Payment started — your subscription activates once it's confirmed", "ok");
      closeModal();
    }
  };

  return (
    <>
      <div className="row gap12" style={{ marginBottom: 16 }}>
        <Avatar name={target.name ?? target.username} src={target.avatar} size={48} initialsOnly />
        <div className="col">
          <div className="b7 uname">{target.name ?? target.username}</div>
          <div className="muted t13">@{target.username}</div>
        </div>
      </div>

      {noPriceSet ? (
        <div className="muted t13" style={{ marginBottom: 14 }}>
          This creator hasn&apos;t set a subscription price yet.
        </div>
      ) : (
        <>
          <div
            className="row between hair"
            style={{ padding: "13px 15px", borderRadius: 12, marginBottom: 14 }}
          >
            <div className="row gap8">
              <Icon n="cal" s={16} c="var(--blue-ink)" />
              <span className="b6">Monthly subscription</span>
            </div>
            <span className="blue b7">
              {quote?.planAmount != null
                ? formatMoney(quote.planAmount, quote.planCurrency)
                : hasFee
                  ? `${formatPrice(fee as number, PAYMENT_CURRENCY)}/mo`
                  : "…"}
            </span>
          </div>

          <div className="muted t11 up" style={{ marginBottom: 6 }}>
            Pay in
          </div>
          <div className="row gap10" style={{ marginBottom: 10 }}>
            {PAY_CURRENCIES.map((c) => (
              <button
                key={c.code}
                type="button"
                className="card row center gap8"
                aria-pressed={currency === c.code}
                disabled={busy}
                onClick={() => setCurrency(c.code)}
                style={{
                  flex: 1,
                  padding: "14px 10px",
                  borderWidth: currency === c.code ? 2 : 1,
                  borderColor: currency === c.code ? "var(--blue-ink)" : "var(--line)",
                  background: currency === c.code ? "rgba(37,153,246,.1)" : "",
                }}
              >
                <span style={{ fontSize: 20 }}>{c.flag}</span>
                <span className="b7 t15">{c.code}</span>
              </button>
            ))}
          </div>

          {quoteLoading && (
            <div className="muted t12" style={{ marginBottom: 14 }}>
              Fetching price in {currency}…
            </div>
          )}
          {quoteFailed && (
            <div className="t12" style={{ marginBottom: 14, color: "var(--coral-ink)" }}>
              Exchange rate not available for {currency} — try another currency.
            </div>
          )}
          {!quoteLoading && !quoteFailed && quote?.payAmount != null && (
            <div
              className="row between hair"
              style={{ padding: "13px 15px", borderRadius: 12, marginBottom: 14 }}
            >
              <span className="b6">You pay</span>
              <span className="mint b7">
                {formatMoney(quote.payAmount, quote.payCurrency)}
                {quote.rate != null && quote.payCurrency !== quote.planCurrency && (
                  <span className="muted t12" style={{ marginLeft: 6, fontWeight: 400 }}>
                    (rate {quote.rate})
                  </span>
                )}
              </span>
            </div>
          )}
        </>
      )}

      {!noPriceSet && !busy && (
        <>
          <div className="muted t11 up" style={{ marginBottom: 6 }}>
            Pay with
          </div>
          <div className="row gap8" style={{ marginBottom: 14 }}>
            {PAYMENT_PROVIDERS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="card row between"
                aria-pressed={provider === p.id}
                onClick={() => setProvider(p.id)}
                style={{
                  flex: 1,
                  padding: "12px 14px",
                  borderWidth: provider === p.id ? 2 : 1,
                  borderColor: provider === p.id ? "var(--blue-ink)" : "var(--line)",
                  background: provider === p.id ? "rgba(37,153,246,.1)" : "",
                }}
              >
                <span className="b7 t14">{p.label}</span>
                {provider === p.id && (
                  <Icon n="check" s={15} c="var(--blue-ink)" />
                )}
              </button>
            ))}
          </div>
        </>
      )}

      {phase === "failed" && error && (
        <div className="t13" style={{ marginBottom: 12, color: "var(--coral-ink)" }}>
          {error}
        </div>
      )}

      <button
        className="btn btn-blue btn-block"
        disabled={!canPay || busy}
        onClick={startSubscribe}
      >
        {phase === "initiating"
          ? "Starting payment…"
          : canPay
            ? `Subscribe · ${formatMoney(quote!.payAmount, quote!.payCurrency)}/mo`
            : noPriceSet
              ? "Unavailable"
              : "Fetching price…"}
      </button>
      {phase === "failed" && (
        <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={reset}>
          Try again
        </button>
      )}
      <div className="row center muted2 t12" style={{ marginTop: 10 }}>
        Cancel anytime · Secured by{" "}
        {PAYMENT_PROVIDERS.find((p) => p.id === provider)?.label}
      </div>
    </>
  );
}

// USD base prices for each pack — currency conversion applied at render time
// Fixed marketing price points, in USD — the pack sizes themselves. How
// many coins each one actually buys comes from the real rate below, not a
// guessed ratio: the backend decides the real credited amount on a real
// COIN_PURCHASE regardless of what this UI predicts, so the prediction
// should use its real rate too.
const PACK_USD_PRICES = [5, 10, 20, 49];
// Only used as a placeholder label before GET coins/rates/{PAYMENT_CURRENCY}
// resolves — never used for anything actually sent to the backend. Scaled
// from the old 1-cent-per-coin USD assumption into NGN terms.
const FALLBACK_RATE_PER_COIN = 0.01 * (EXCHANGE_RATES[PAYMENT_CURRENCY] ?? 1);

function CoinsModal() {
  const { closeModal, toast } = useAppStore();
  const { data: coinBalanceData } = useCoinBalance();
  const coinBalance = coinBalanceData?.data?.coinBalance ?? 0;
  // The currency to pay in — user-selectable, same reasoning as
  // SubscribeModal's picker. coins/rates/{currency} already took a free
  // currency param before that modal's quote endpoint existed, so coin
  // purchases get the same free currency choice without needing a new
  // backend endpoint — see useFinance.ts's file header.
  const [currency, setCurrency] = useState(PAYMENT_CURRENCY);
  const {
    data: ratesData,
    isLoading: ratesLoading,
    isError: ratesFailed,
  } = useCoinRates(currency);
  const coinsFallbackRate = 0.01 * (EXCHANGE_RATES[currency] ?? 1);
  const ratePerCoin = ratesData?.data?.current?.ratePerCoin || coinsFallbackRate;
  // Marketing prices are anchored in USD; every coin/payment calculation
  // converts that anchor to the real payment currency first, so what's
  // charged always matches what's shown.
  const coinsForUsd = (usd: number) => Math.floor(toLocalAmount(usd, currency) / ratePerCoin);
  const [sel, setSel] = useState<number | null>(2);
  const [customLocal, setCustomLocal] = useState("");
  const [provider, setProvider] = useState<"paystack" | "monnify">("paystack");

  // Custom input is entered directly in the selected currency — converted to
  // the USD anchor just so it can share coinsForUsd's math with the packs.
  const customVal = parseFloat(customLocal);
  const customValid = !isNaN(customVal) && customVal >= 1;
  const customUsd = customValid ? toUsd(customVal, currency) : 0;
  const customCoins = customValid ? coinsForUsd(customUsd) : 0;

  const activePackUsd = sel !== null ? PACK_USD_PRICES[sel] : null;
  const displayCoins = activePackUsd != null ? coinsForUsd(activePackUsd) : customCoins;
  const canBuy = activePackUsd !== null || customValid;

  const { phase, error, pay, reset } = useCheckoutPayment(async () => {
    toast(`${displayCoins.toLocaleString()} coins added to your wallet`, "ok");
  });
  const busy = phase === "initiating";

  const handleCustomChange = (v: string) => {
    const clean = v.replace(/[^0-9.]/g, "").replace(/^(\d*\.?\d*).*$/, "$1");
    setCustomLocal(clean);
    setSel(null);
  };

  const handlePackSelect = (i: number) => {
    setSel(i);
    setCustomLocal("");
  };

  const handleBuy = () => {
    if (!canBuy || busy) return;
    const usd = activePackUsd ?? customUsd;
    // Codam (backend): webhook settlement lands ~2-10s after checkout —
    // close as soon as it opens instead of waiting on verify in this modal.
    pay({
      amount: toLocalAmount(usd, currency),
      currency,
      provider,
      purpose: "COIN_PURCHASE",
      description: `${displayCoins.toLocaleString()} coins`,
    }).then((opened) => {
      if (opened) {
        toast("Payment started — your coins land once it's confirmed", "ok");
        closeModal();
      }
    });
  };

  // Currency symbol for the custom input prefix — always the selected pay
  // currency, not the viewer's own locale/display currency, since that's
  // what's actually charged.
  const currencySymbol = (() => {
    try {
      return (
        new Intl.NumberFormat(undefined, {
          style: "currency",
          currency,
          maximumFractionDigits: 0,
        })
          .formatToParts(0)
          .find((p) => p.type === "currency")?.value ?? currency
      );
    } catch {
      return currency;
    }
  })();

  return (
    <>
      <div className="b7 t20" style={{ marginBottom: 4 }}>
        Buy coins
      </div>
      <div className="muted t13" style={{ marginBottom: 8 }}>
        Coins power gifts, tips, and PPV unlocks.
      </div>
      <div className="row between muted t13" style={{ marginBottom: 10 }}>
        <span>Current balance</span>
        <span className="amber b7">{coinBalance.toLocaleString()} coins</span>
      </div>

      <div className="muted t11 up" style={{ marginBottom: 6 }}>
        Pay in
      </div>
      <div className="row gap10" style={{ marginBottom: 10 }}>
        {PAY_CURRENCIES.map((c) => (
          <button
            key={c.code}
            type="button"
            className="card row center gap8"
            aria-pressed={currency === c.code}
            onClick={() => setCurrency(c.code)}
            style={{
              flex: 1,
              padding: "14px 10px",
              borderWidth: currency === c.code ? 2 : 1,
              borderColor: currency === c.code ? "var(--blue-ink)" : "var(--line)",
              background: currency === c.code ? "rgba(37,153,246,.1)" : "",
            }}
          >
            <span style={{ fontSize: 20 }}>{c.flag}</span>
            <span className="b7 t15">{c.code}</span>
          </button>
        ))}
      </div>
      {ratesLoading && (
        <div className="muted t12" style={{ marginBottom: 10 }}>
          Fetching rate for {currency}…
        </div>
      )}
      {ratesFailed && (
        <div className="t12" style={{ marginBottom: 10, color: "var(--coral-ink)" }}>
          Exchange rate not available for {currency} — try another currency.
        </div>
      )}

      <div className="grid g2 gap10" style={{ marginBottom: 14 }}>
        {PACK_USD_PRICES.map((usd, i) => (
          <button
            key={i}
            onClick={() => handlePackSelect(i)}
            aria-pressed={sel === i}
            className="card col center gap4"
            style={{
              padding: 16,
              borderColor: sel === i ? "var(--amber)" : "var(--line)",
              background: sel === i ? "rgba(252,164,75,.06)" : "",
            }}
          >
            <span className="chip-coin">
              <Icon n="coin" s={14} />
              {coinsForUsd(usd).toLocaleString()}
            </span>
            <span className="b7 t18">{formatPrice(usd, currency)}</span>
          </button>
        ))}
      </div>

      {/* Custom amount — input is in local currency */}
      <div
        className="card"
        style={{
          padding: "12px 14px",
          marginBottom: 14,
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <span className="muted t13" style={{ flex: "none" }}>
          Custom amount
        </span>
        <div className="row gap6 grow" style={{ position: "relative" }}>
          <span
            className="muted b6"
            style={{
              position: "absolute",
              left: 10,
              top: "50%",
              transform: "translateY(-50%)",
              pointerEvents: "none",
              fontSize: 13,
            }}
          >
            {currencySymbol}
          </span>
          <input
            className="input"
            style={{
              paddingLeft:
                currencySymbol.length > 2
                  ? 48
                  : currencySymbol.length > 1
                    ? 36
                    : 22,
              flex: 1,
            }}
            placeholder="0.00"
            inputMode="decimal"
            aria-label={`Custom amount in ${currency}`}
            value={customLocal}
            onChange={(e) => handleCustomChange(e.target.value)}
          />
        </div>
        {customValid && (
          <span className="chip-coin" style={{ flex: "none" }}>
            <Icon n="coin" s={13} />
            {customCoins.toLocaleString()}
          </span>
        )}
      </div>

      {canBuy && !busy && (
        <>
          <div className="muted t11 up" style={{ marginBottom: 6 }}>
            Pay with
          </div>
          <div className="row gap8" style={{ marginBottom: 14 }}>
            {PAYMENT_PROVIDERS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="card row between"
                aria-pressed={provider === p.id}
                onClick={() => setProvider(p.id)}
                style={{
                  flex: 1,
                  padding: "12px 14px",
                  borderWidth: provider === p.id ? 2 : 1,
                  borderColor: provider === p.id ? "var(--blue-ink)" : "var(--line)",
                  background: provider === p.id ? "rgba(37,153,246,.1)" : "",
                }}
              >
                <span className="b7 t14">{p.label}</span>
                {provider === p.id && (
                  <Icon n="check" s={15} c="var(--blue-ink)" />
                )}
              </button>
            ))}
          </div>
        </>
      )}

      {phase === "failed" && error && (
        <div className="t13" style={{ marginBottom: 10, color: "var(--coral-ink)" }}>
          {error}
        </div>
      )}

      <button
        className="btn btn-coin btn-block"
        disabled={!canBuy || busy || ratesFailed}
        onClick={handleBuy}
      >
        {phase === "initiating"
          ? "Starting payment…"
          : canBuy
            ? `Pay ${activePackUsd != null ? formatPrice(activePackUsd, currency) : formatPrice(customUsd, currency)} · get ${displayCoins.toLocaleString()} coins`
            : "Select an amount"}
      </button>
      {phase === "failed" && (
        <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={reset}>
          Try again
        </button>
      )}
    </>
  );
}

const GIFTS: Array<[string, number]> = [
  ["🌹", 50],
  ["🎁", 200],
  ["💎", 500],
  ["👑", 1000],
  ["🔥", 20],
  ["⭐", 100],
  ["🚀", 750],
  ["💰", 500],
];

function GiftModal({ c = CREATORS[0] }: { c?: Creator }) {
  const { toast, closeModal, openModal } = useAppStore();
  const { data: coinBalanceData } = useCoinBalance();
  const coinBalance = coinBalanceData?.data?.coinBalance ?? 0;
  const transfer = useCoinTransfer();
  const [sel, setSel] = useState<number | null>(1);
  // Custom amount is raw coins — coins/transfers takes a plain `amount`, no
  // currency involved (same reasoning as GIFTS' presets), so there's no
  // conversion to do here, unlike CoinsModal/TipModal's local-currency inputs.
  const [customCoins, setCustomCoins] = useState("");
  const customVal = parseInt(customCoins || "0", 10);
  const customValid = customVal > 0;
  const amount = sel !== null ? GIFTS[sel][1] : customVal;
  const canSend = sel !== null || customValid;
  const short = canSend && coinBalance < amount;

  const handleCustomChange = (v: string) => {
    setCustomCoins(v.replace(/\D/g, ""));
    setSel(null);
  };

  const handlePresetSelect = (i: number) => {
    setSel(i);
    setCustomCoins("");
  };

  const send = () => {
    if (!canSend) return;
    if (short) {
      closeModal();
      openModal("coins");
      return;
    }
    transfer.mutate(
      { recipientUsername: c.handle, amount },
      {
        onSuccess: () => {
          closeModal();
          toast(
            `Gift ${sel !== null ? GIFTS[sel][0] : "🎁"} sent to @${c.handle}`,
            "ok",
          );
        },
      },
    );
  };

  return (
    <>
      <div className="b7 t20" style={{ marginBottom: 4 }}>
        Send a gift
      </div>
      <div className="muted t13" style={{ marginBottom: 14 }}>
        to {c.name} — they receive 80% of coin value.
      </div>
      <div className="grid g4 gap10" style={{ marginBottom: 14 }}>
        {GIFTS.map((g, i) => (
          <button
            key={i}
            onClick={() => handlePresetSelect(i)}
            aria-pressed={sel === i}
            className="card col center gap4"
            style={{
              padding: "14px 4px",
              borderColor: sel === i ? "var(--amber)" : "var(--line)",
            }}
          >
            <span style={{ fontSize: 22 }} aria-hidden>
              {g[0]}
            </span>
            <span className="chip-coin" style={{ padding: "2px 7px" }}>
              {g[1]}
            </span>
          </button>
        ))}
      </div>
      <div
        className="card"
        style={{
          padding: "12px 14px",
          marginBottom: 14,
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <span className="muted t13" style={{ flex: "none" }}>
          Custom amount
        </span>
        <input
          className="input"
          style={{ flex: 1 }}
          placeholder="Coins"
          inputMode="numeric"
          aria-label="Custom gift amount in coins"
          value={customCoins}
          onChange={(e) => handleCustomChange(e.target.value)}
        />
        {customValid && (
          <span className="chip-coin" style={{ flex: "none" }}>
            <Icon n="coin" s={13} />
            {customVal.toLocaleString()}
          </span>
        )}
      </div>
      <div className="row between muted t13" style={{ marginBottom: 12 }}>
        <span>Your balance</span>
        <span className="amber b7">{coinBalance.toLocaleString()} coins</span>
      </div>
      <button
        className="btn btn-grad btn-block"
        disabled={transfer.isPending || !canSend}
        onClick={send}
      >
        {transfer.isPending
          ? "Sending…"
          : short
            ? "Top up & send"
            : canSend
              ? `Send gift · ${amount.toLocaleString()} coins`
              : "Send gift"}
      </button>
    </>
  );
}

function PpvModal({ p }: { p: Post }) {
  const { closeModal, openModal, toast } = useAppStore();
  const setUnlocked = useAppStore((s) => s.unlockPost);
  const { data: coinBalanceData } = useCoinBalance();
  const coinBalance = coinBalanceData?.data?.coinBalance ?? 0;
  const { unlock, isUnlocking } = useUnlockContent(p.id);

  const price = p?.price ?? 0;
  const short = coinBalance < price;

  return (
    <div className="col center" style={{ gap: 12, textAlign: "center" }}>
      <div
        className="feature-ic"
        style={{ background: "rgba(37,153,246,.16)" }}
      >
        <Icon n="lock" c="var(--blueL-ink)" />
      </div>
      <div className="b7 t20">Unlock this content</div>
      <div className="muted t14">
        Pay {price} coins to permanently unlock this drop
        {p?.who ? ` from ${p.who}` : ""}.
      </div>
      <div
        className="row between hair wfull"
        style={{ padding: "12px 14px", borderRadius: 12 }}
      >
        <span className="muted t13">Your balance</span>
        <span className={"b7 " + (short ? "coral" : "amber")}>
          {coinBalance.toLocaleString()} coins
        </span>
      </div>
      {short && (
        <div className="t13 coral">
          You need {(price - coinBalance).toLocaleString()} more coins.
        </div>
      )}
      <button
        className="btn btn-blue btn-block"
        disabled={isUnlocking}
        onClick={() => {
          if (short) {
            closeModal();
            openModal("coins");
            return;
          }
          // POST contents/{id}/unlock — confirmed from content-mgt's
          // swagger. Deducts coinPrice server-side; `unlockPost` here is
          // just the local store's own setter (reused to flip `unlocked`
          // for the UI without also re-spending coins client-side, since
          // the real spend already happened on the server).
          unlock({
            onSuccess: () => {
              setUnlocked(p);
              toast("Content unlocked 🔓", "ok");
              closeModal();
            },
            onError: (message) => toast(message, "err"),
          });
        }}
      >
        {isUnlocking
          ? "Unlocking…"
          : short
            ? "Top up & unlock"
            : `Unlock for ${price} coins`}
      </button>
    </div>
  );
}

// There is no direct cash-tip endpoint anywhere in the finance spec — the
// TransactionType enum itself only has DEPOSIT/WITHDRAWAL/COIN_PURCHASE/
// COIN_TRANSFER/SUBSCRIPTION_PAYMENT/REFUND/ADJUSTMENT, nothing for a bare
// "tip". The only real way to move value peer-to-peer is COIN_TRANSFER, the
// same mechanism GiftModal uses — so a tip here is a coin transfer too, with
// the preset dollar amounts converted to coins at the real rate (GET
// coins/rates/{PAYMENT_CURRENCY}) instead of invented ones, and the label
// changed from the old (never true) "billed to your card" to what actually
// happens.
function TipModal({ c = CREATORS[0] }: { c?: Creator }) {
  const { toast, closeModal, openModal } = useAppStore();
  const { data: coinBalanceData } = useCoinBalance();
  const coinBalance = coinBalanceData?.data?.coinBalance ?? 0;
  const { data: ratesData } = useCoinRates(PAYMENT_CURRENCY);
  const ratePerCoin = ratesData?.data?.current?.ratePerCoin;
  const transfer = useCoinTransfer();
  const [sel, setSel] = useState<number | null>(1);
  const [customLocal, setCustomLocal] = useState("");
  const TIPS = [5, 10, 25, 50, 100, 200];
  const customVal = parseFloat(customLocal);
  const customValid = !isNaN(customVal) && customVal >= 1;
  const usd = sel !== null ? TIPS[sel] : customVal;
  const canSend = sel !== null || customValid;
  // Falls back to the old 100-coins-per-$1 (now NGN-scaled) assumption only
  // while the real rate hasn't loaded yet — never used for what's actually
  // sent, just the button label before ratesData resolves.
  const coinAmount = Math.round(toLocalAmount(usd, PAYMENT_CURRENCY) / (ratePerCoin || FALLBACK_RATE_PER_COIN));
  const short = canSend && coinBalance < coinAmount;

  const handleCustomChange = (v: string) => {
    const clean = v.replace(/[^0-9.]/g, "").replace(/^(\d*\.?\d*).*$/, "$1");
    setCustomLocal(clean);
    setSel(null);
  };

  const handlePresetSelect = (i: number) => {
    setSel(i);
    setCustomLocal("");
  };

  const send = () => {
    if (!canSend) return;
    if (short) {
      closeModal();
      openModal("coins");
      return;
    }
    transfer.mutate(
      { recipientUsername: c.handle, amount: coinAmount },
      {
        onSuccess: () => {
          closeModal();
          toast(`${coinAmount.toLocaleString()}-coin tip sent to @${c.handle}`, "ok");
        },
      },
    );
  };

  return (
    <>
      <div className="b7 t20" style={{ marginBottom: 4 }}>
        Send a tip
      </div>
      <div className="muted t13" style={{ marginBottom: 14 }}>
        to {c.name} · paid from your coin balance.
      </div>
      <div className="grid g3 gap10" style={{ marginBottom: 14 }}>
        {TIPS.map((v, i) => (
          <button
            key={i}
            onClick={() => handlePresetSelect(i)}
            aria-pressed={sel === i}
            className="card row center"
            style={{
              padding: "14px 4px",
              borderColor: sel === i ? "var(--mint)" : "var(--line)",
            }}
          >
            <span className="b7 t18 mint">{formatPrice(v, PAYMENT_CURRENCY)}</span>
          </button>
        ))}
      </div>
      <div
        className="card"
        style={{
          padding: "12px 14px",
          marginBottom: 14,
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <span className="muted t13" style={{ flex: "none" }}>
          Custom amount
        </span>
        <input
          className="input"
          style={{ flex: 1 }}
          placeholder={`0.00 ${PAYMENT_CURRENCY}`}
          inputMode="decimal"
          aria-label={`Custom tip amount in ${PAYMENT_CURRENCY}`}
          value={customLocal}
          onChange={(e) => handleCustomChange(e.target.value)}
        />
        {customValid && (
          <span className="chip-coin" style={{ flex: "none" }}>
            <Icon n="coin" s={13} />
            {Math.round(
              toLocalAmount(customVal, PAYMENT_CURRENCY) / (ratePerCoin || FALLBACK_RATE_PER_COIN),
            ).toLocaleString()}
          </span>
        )}
      </div>
      <div className="row between muted t13" style={{ marginBottom: 12 }}>
        <span>Your balance</span>
        <span className="amber b7">{coinBalance.toLocaleString()} coins</span>
      </div>
      <button
        className="btn btn-grad btn-block"
        disabled={transfer.isPending || !canSend}
        onClick={send}
      >
        {transfer.isPending
          ? "Sending…"
          : short
            ? "Top up & send"
            : canSend
              ? `Send ${formatPrice(usd, PAYMENT_CURRENCY)} tip · ${coinAmount.toLocaleString()} coins`
              : "Send tip"}
      </button>
    </>
  );
}

// Real-ified from a fully local/mock action (S.report just set a flag in the
// store and toasted — POST /reports was never a real endpoint) against the
// actual POST profile/report schema: { reportedUserEmail (required), type
// (required enum), reported (optional free text) }. The old 7-option mock
// list (REPORT_REASONS) doesn't correspond to the real 4-value enum
// (C_AB/L_CHAT/U_AB/OTHER — exact meaning of the abbreviations isn't
// documented, only the values), so it's replaced with labels for the 3 that
// make sense for "report this post": content policy violation, user
// harassment, or other. L_CHAT is dropped from this modal specifically —
// it reads as "live chat" abuse, not applicable to a post/reel report; wire
// it in separately if a report action is ever added to the live chat panel.
const REPORT_TYPES: Array<[string, string]> = [
  ["C_AB", "Content violates guidelines"],
  ["U_AB", "Harassment or abusive behavior"],
  ["OTHER", "Other"],
];

function ReportModal({ p }: { p: FeedPost }) {
  const { report, closeModal } = useAppStore();
  const [sel, setSel] = useState<string | null>(null);
  const [details, setDetails] = useState("");

  const reportMutation = useCustomMutation({
    endpoint: "profile/report",
    successMessage: () =>
      "Report submitted — Trust & Safety reviews within 24h",
    onSuccessCallback: () => {
      // Local-only bookkeeping (no confirmed "did I report this" GET
      // endpoint to check instead) — purely drives the post menu's
      // "Reported ✓" state, same as before this was wired to the real API.
      report(p.id, sel ?? "OTHER");
      closeModal();
    },
    onError: () => {},
  });

  return (
    <>
      <div className="row between" style={{ marginBottom: 6 }}>
        <div className="b7 t20">Report this post</div>
        <button className="muted" onClick={closeModal} aria-label="Close">
          <Icon n="x" s={18} />
        </button>
      </div>
      <div className="muted t13" style={{ marginBottom: 14 }}>
        Your report is anonymous. @{p?.handle} won&apos;t know who reported.
      </div>
      <div className="col gap6" style={{ marginBottom: 12 }}>
        {REPORT_TYPES.map(([type, label]) => (
          <label
            key={type}
            className="row gap10 hair t13 b6"
            onClick={() => setSel(type)}
            style={{
              padding: "10px 12px",
              borderRadius: 10,
              cursor: "pointer",
              borderColor: sel === type ? "var(--coral)" : "var(--line)",
              background: sel === type ? "rgba(243,106,70,.06)" : "",
            }}
          >
            <input
              type="radio"
              checked={sel === type}
              onChange={() => setSel(type)}
            />
            {label}
          </label>
        ))}
      </div>
      <textarea
        className="input"
        placeholder="Add details (optional)"
        rows={2}
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        style={{ marginBottom: 12, resize: "none", width: "100%" }}
      />
      <button
        className="btn btn-red btn-block"
        disabled={sel == null || !p?.authorEmail || reportMutation.isPending}
        onClick={() => {
          if (!sel || !p?.authorEmail) return;
          reportMutation.mutate({
            reportedUserEmail: p.authorEmail,
            type: sel,
            ...(details.trim() ? { reported: details.trim() } : {}),
          });
        }}
      >
        {reportMutation.isPending ? "Submitting…" : "Submit report"}
      </button>
      <div className="row center muted2 t12" style={{ marginTop: 10 }}>
        False reports may limit your account
      </div>
    </>
  );
}

/** Wraps the real PostComposer (the same component the feed uses) in the
 * modal's own title-row + close button, matching every sibling modal here.
 * `framed={false}` drops PostComposer's own outer card chrome so it doesn't
 * nest a card inside ModalHost's `.modal` card.
 *
 * Dropped from the old mock version: the visibility/tier picker
 * (Everyone / Subscribers / Tier / Pay-per-view) and its PPV price input —
 * PostComposer has no equivalent concept yet, so wiring it live would be
 * fake UI. Left below, commented out, so the markup/state isn't lost if this
 * gets built for real later. It isn't rendered right now. */
function ComposeModal() {
  const { closeModal } = useAppStore();

  // --- visibility / PPV tier picker — not wired to PostComposer yet ---
  // const [vis, setVis] = useState("Everyone");
  // const [price, setPrice] = useState("150");

  return (
    <>
      <div className="row between" style={{ marginBottom: 14 }}>
        <div className="b7 t20">Create post</div>
        <button className="muted" onClick={closeModal} aria-label="Close">
          <Icon n="x" s={18} />
        </button>
      </div>
      <PostComposer framed={false} onClose={closeModal} onPosted={closeModal} />

      {/* --- visibility / PPV tier picker — disabled until PostComposer
          supports tiers; re-enable the state above and drop this back in
          below PostComposer when that lands.

      <label className="label" style={{ marginTop: 12 }}>Who can see this</label>
      <div className="row gap8 wrap" style={{ marginBottom: 12 }}>
        {["Everyone", "Subscribers", "Tier: VIP", "Pay-per-view"].map((v) => (
          <span
            key={v}
            className={"tag" + (vis === v ? " on" : "")}
            style={{ cursor: "pointer" }}
            onClick={() => setVis(v)}
          >
            {v}
          </span>
        ))}
      </div>
      {vis === "Pay-per-view" && (
        <div
          className="row hair"
          style={{
            padding: "0 14px",
            borderRadius: 14,
            marginBottom: 12,
            gap: 8,
          }}
        >
          <Icon n="coin" s={16} c="var(--amber-ink)" />
          <input className="input" aria-label="Price in coins" style={{ border: "none", background: "none" }} value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ""))} />
          <span className="muted t13">coins to unlock</span>
        </div>
      )}

      */}
    </>
  );
}

function StoryComposeModal() {
  const { closeModal } = useAppStore();
  return (
    <>
      <div className="row between" style={{ marginBottom: 14 }}>
        <div className="b7 t20">Add to your story</div>
        <button className="muted" onClick={closeModal}>
          <Icon n="x" s={18} />
        </button>
      </div>
      <StoryComposer onClose={closeModal} onPosted={closeModal} />
    </>
  );
}

// Real against POST finances/withdrawals — see useFinance.ts's file header
// for why this is a plain amount/bankCode/accountNumber form rather than the
// old saved-accounts UI: there's no persistence, listing, or account-name-
// resolution endpoint anywhere in the spec to back that with.
function PayoutModal() {
  const { closeModal, toast } = useAppStore();
  const { data: walletData } = useWallet();
  const wallet = walletData?.data;
  const invalidateWithdrawals = useInvalidateWithdrawals();

  const [amt, setAmt] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Withdraw in whatever currency the wallet balance is actually denominated
  // in (wallet?.currency), not the fixed NGN used for payments — a
  // withdrawal draws down an existing balance, so it has to match that
  // balance's own currency, not the payment-provider currency new money
  // comes in through. Falls back to PAYMENT_CURRENCY only if the field is
  // ever missing outright.
  const withdrawCurrency = wallet?.currency || PAYMENT_CURRENCY;

  const n = parseFloat(amt || "0");
  const available = wallet?.availableBalance ?? 0;
  const err =
    !amt || n <= 0
      ? null // don't show an error before the user's typed anything
      : n > available
        ? `Exceeds your available balance (${formatMoney(available, withdrawCurrency)})`
        : null;

  const canSubmit =
    n > 0 && !err && bankCode.trim() !== "" && accountNumber.trim() !== "";

  const submit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await requestWithdrawal({
        amount: n,
        currency: withdrawCurrency,
        bankCode: bankCode.trim(),
        accountNumber: accountNumber.trim(),
      });
      invalidateWithdrawals();
      const status = res?.data?.status;
      toast(
        `Withdrawal of ${formatMoney(n, withdrawCurrency)} requested${status ? ` · ${status}` : ""}`,
        "ok",
      );
      closeModal();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Withdrawal couldn't be started");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="b7 t20" style={{ marginBottom: 4 }}>
        Withdraw earnings
      </div>
      <div className="muted t13" style={{ marginBottom: 16 }}>
        Available: {formatMoney(available, withdrawCurrency)}
      </div>
      <label className="label" htmlFor="payout-amount">
        Amount
      </label>
      <div
        className="row hair"
        style={{
          padding: "0 14px",
          borderRadius: 14,
          marginBottom: 6,
          gap: 6,
          borderColor: err ? "rgba(243,106,70,.5)" : "var(--line)",
        }}
      >
        <input
          id="payout-amount"
          className="input"
          aria-label={`Withdrawal amount in ${withdrawCurrency}`}
          placeholder="0.00"
          inputMode="decimal"
          style={{ border: "none", background: "none" }}
          value={amt}
          onChange={(e) => setAmt(e.target.value.replace(/[^0-9.]/g, ""))}
        />
      </div>
      {err && (
        <div className="coral t12" style={{ marginBottom: 10 }}>
          {err}
        </div>
      )}

      <label className="label" htmlFor="payout-bank-code">
        Bank code
      </label>
      <input
        id="payout-bank-code"
        className="input"
        placeholder="e.g. 058"
        style={{ marginBottom: 6 }}
        value={bankCode}
        onChange={(e) => setBankCode(e.target.value)}
      />
      <div className="muted t12" style={{ marginBottom: 14 }}>
        Your bank's routing code — check with your bank, or Paystack/Monnify's
        bank list.
      </div>

      <label className="label" htmlFor="payout-account-number">
        Account number
      </label>
      <input
        id="payout-account-number"
        className="input"
        placeholder="0000000000"
        inputMode="numeric"
        style={{ marginBottom: 14 }}
        value={accountNumber}
        onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
      />

      {error && (
        <div className="t13" style={{ marginBottom: 12, color: "var(--coral-ink)" }}>
          {error}
        </div>
      )}

      <button
        className="btn btn-grad btn-block"
        disabled={!canSubmit || submitting}
        onClick={submit}
      >
        {submitting
          ? "Requesting…"
          : `Withdraw ${n > 0 ? formatMoney(n, withdrawCurrency) : ""}`}
      </button>
    </>
  );
}

// Real against POST finances/payments with purpose: "DEPOSIT" — confirmed
// from finances/docs: InitiatePaymentRq's `purpose` is a plain string (no
// enum, no role restriction anywhere in the spec), and TransactionType
// already includes DEPOSIT alongside COIN_PURCHASE/SUBSCRIPTION/WITHDRAWAL —
// reverify-button.tsx already treats it as a reverifiable payment type, it
// just had no initiating flow anywhere until now. Unlike CoinsModal/
// SubscribeModal there's no quote/rate endpoint for a deposit, so this
// charges directly in the wallet's own currency (same reasoning
// PayoutModal's withdrawCurrency already uses) rather than guessing at a
// conversion nothing in the spec backs. Entry point is creator-only by this
// app's own choice (studio/earnings.tsx, wallet.tsx's creator branch) since
// a fan's wallet only ever needs coins (already covered by Buy Coins) — the
// backend itself doesn't gate DEPOSIT to creators.
function DepositModal() {
  const { closeModal, toast } = useAppStore();
  const { data: walletData } = useWallet();
  const wallet = walletData?.data;
  const currency = wallet?.currency || PAYMENT_CURRENCY;

  const [amt, setAmt] = useState("");
  const [provider, setProvider] = useState<"paystack" | "monnify">("paystack");

  const n = parseFloat(amt || "0");
  const canSubmit = n > 0;

  const { phase, error, pay } = useCheckoutPayment(async () => {
    toast(`${formatMoney(n, currency)} added to your wallet`, "ok");
  });
  const busy = phase === "initiating";

  const handleFund = () => {
    if (!canSubmit || busy) return;
    pay({
      amount: n,
      currency,
      provider,
      purpose: "DEPOSIT",
      description: "Wallet top-up",
    }).then((opened) => {
      if (opened) {
        toast("Payment started — your balance updates once it's confirmed", "ok");
        closeModal();
      }
    });
  };

  return (
    <>
      <div className="b7 t20" style={{ marginBottom: 4 }}>
        Fund wallet
      </div>
      <div className="muted t13" style={{ marginBottom: 16 }}>
        Available: {formatMoney(wallet?.availableBalance, currency)}
      </div>

      <label className="label" htmlFor="deposit-amount">
        Amount ({currency})
      </label>
      <div className="row hair" style={{ padding: "0 14px", borderRadius: 14, marginBottom: 14 }}>
        <input
          id="deposit-amount"
          className="input"
          aria-label={`Amount in ${currency}`}
          placeholder="0.00"
          inputMode="decimal"
          style={{ border: "none", background: "none" }}
          value={amt}
          disabled={busy}
          onChange={(e) => setAmt(e.target.value.replace(/[^0-9.]/g, ""))}
        />
      </div>

      {canSubmit && !busy && (
        <>
          <div className="muted t11 up" style={{ marginBottom: 6 }}>
            Pay with
          </div>
          <div className="row gap8" style={{ marginBottom: 14 }}>
            {PAYMENT_PROVIDERS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="card row between"
                aria-pressed={provider === p.id}
                onClick={() => setProvider(p.id)}
                style={{
                  flex: 1,
                  padding: "12px 14px",
                  borderWidth: provider === p.id ? 2 : 1,
                  borderColor: provider === p.id ? "var(--blue-ink)" : "var(--line)",
                  background: provider === p.id ? "rgba(37,153,246,.1)" : "",
                }}
              >
                <span className="b7 t14">{p.label}</span>
                {provider === p.id && <Icon n="check" s={15} c="var(--blue-ink)" />}
              </button>
            ))}
          </div>
        </>
      )}

      {phase === "failed" && error && (
        <div className="t13" style={{ marginBottom: 12, color: "var(--coral-ink)" }}>
          {error}
        </div>
      )}

      <button
        className="btn btn-grad btn-block"
        disabled={!canSubmit || busy}
        onClick={handleFund}
      >
        {busy ? "Starting payment…" : `Fund wallet ${n > 0 ? formatMoney(n, currency) : ""}`}
      </button>
    </>
  );
}

// Real against POST/GET finances/wallet/currency-change + its /cancel.
// Confirmed from the backend team: a wallet's currency can only ever be
// changed ONCE (lifetime, not per-request), and a requested change needs
// admin approval after a 7-day wait before it executes. Only EXECUTED is
// treated as "used up" here — a REJECTED or CANCELLED prior request is
// assumed not to consume the one-time allowance (not explicitly confirmed
// either way, but the alternative — permanently locking someone out after
// an admin rejection — reads as the less likely intent). Currency list
// reuses SUPPORTED_CURRENCIES, not the USD/NGN-only PAY_CURRENCIES above:
// this isn't a payment currency, it's which currency the wallet itself is
// denominated in, so the fuller list applies.
function WalletCurrencyChangeModal() {
  const { toast, closeModal } = useAppStore();
  const { data: walletData } = useWallet();
  const wallet = walletData?.data;
  const { data: changeData, isLoading } = useCurrencyChangeStatus();
  const change = changeData?.data;
  const invalidate = useInvalidateCurrencyChange();

  const [currency, setCurrency] = useState(
    SUPPORTED_CURRENCIES.find((c) => c !== (wallet?.currency ?? "")) ?? "USD",
  );
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const alreadyUsed = change?.status === "EXECUTED";
  const pending = change?.status === "REQUESTED";

  const submit = async () => {
    if (currency === wallet?.currency || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await requestCurrencyChange({ currency, reason: reason.trim() || undefined });
      invalidate();
      toast(
        `Currency change to ${currency} requested — it needs admin approval and a 7-day wait before it takes effect`,
        "ok",
      );
      closeModal();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Couldn't request the change");
    } finally {
      setSubmitting(false);
    }
  };

  const [cancelling, setCancelling] = useState(false);
  const cancel = async () => {
    setCancelling(true);
    try {
      await cancelCurrencyChange();
      invalidate();
      toast("Currency change cancelled", "ok");
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : "Couldn't cancel the request", "err");
    } finally {
      setCancelling(false);
    }
  };

  if (isLoading) {
    return <div className="muted t13">Loading…</div>;
  }

  return (
    <>
      <div className="b7 t20" style={{ marginBottom: 4 }}>
        Wallet currency
      </div>
      <div className="muted t13" style={{ marginBottom: 16 }}>
        Current: <span className="b6">{wallet?.currency ?? "—"}</span>
      </div>

      {alreadyUsed ? (
        <div className="card" style={{ padding: 16 }}>
          <div className="b7 t14" style={{ marginBottom: 4 }}>
            You've already used your one-time currency change
          </div>
          <div className="muted t13">
            Changed to {change?.toCurrency} on{" "}
            {change?.executedDate ? new Date(change.executedDate).toLocaleDateString() : "—"}.
            This can't be done again.
          </div>
        </div>
      ) : pending ? (
        <div className="col gap16">
          <div className="card" style={{ padding: 16 }}>
            <div className="b7 t14" style={{ marginBottom: 4 }}>
              Change to {change?.toCurrency} is pending
            </div>
            <div className="muted t13">
              Needs admin approval.{" "}
              {change?.executableAt
                ? `Earliest it can take effect: ${new Date(change.executableAt).toLocaleDateString()}.`
                : ""}
            </div>
          </div>
          <button className="btn btn-red" disabled={cancelling} onClick={cancel}>
            {cancelling ? "Cancelling…" : "Cancel request"}
          </button>
        </div>
      ) : (
        <div className="col gap16">
          {change?.status === "REJECTED" && (
            <div className="card" style={{ padding: 16 }}>
              <div className="b7 t14" style={{ marginBottom: 4 }}>
                Your last request was rejected
              </div>
              {change?.adminNote && (
                <div className="muted t13">{change.adminNote}</div>
              )}
            </div>
          )}

          <label className="label" htmlFor="currency-change-select">
            New currency
          </label>
          <select
            id="currency-change-select"
            className="input"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c} value={c} disabled={c === wallet?.currency}>
                {c}
              </option>
            ))}
          </select>

          <label className="label" htmlFor="currency-change-reason">
            Reason (optional)
          </label>
          <textarea
            id="currency-change-reason"
            className="input"
            rows={3}
            maxLength={512}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />

          {error && (
            <div className="t13" style={{ color: "var(--coral-ink)" }}>
              {error}
            </div>
          )}

          <button
            className="btn btn-blue"
            disabled={currency === wallet?.currency || submitting}
            onClick={submit}
          >
            {submitting ? "Requesting…" : `Request change to ${currency}`}
          </button>
          <div className="muted t12" style={{ textAlign: "center" }}>
            This can only be done once — needs admin approval and a 7-day wait.
          </div>
        </div>
      )}
    </>
  );
}

// Was "pay 200 coins to unlock this locked DM" (unlockDm, coin balance,
// top-up redirect) against S.dms/S.dmUnlocked — all local-only mock state.
// MESSAGING_FRONTEND.md's real MessageDto has no paid/locked concept at
// all, only paid-SUBSCRIBER-gated conversations as a whole, so there's
// nothing left to wire the old flow to. Repurposed as the disabled
// placeholder for the one remaining PPV-shaped affordance in this app —
// studio/messages.tsx's broadcast composer's "Lock (PPV)" toggle — rather
// than dropped outright, same "real but not backed yet" pattern used
// elsewhere (e.g. settings-account-sessions.tsx's remote session close).
function PaidMsgModal() {
  const { closeModal } = useAppStore();
  return (
    <div className="col center" style={{ gap: 12, textAlign: "center" }}>
      <div
        className="feature-ic"
        style={{ background: "rgba(252,164,75,.16)" }}
      >
        <Icon n="lock" c="var(--amber-ink)" />
      </div>
      <div className="b7 t20">Paid broadcasts aren&apos;t available yet</div>
      <div className="muted t14">
        Charging fans to unlock a broadcast isn&apos;t supported by the
        messaging backend yet — this will let you lock a broadcast behind a
        paid unlock once it is.
      </div>
      <button className="btn btn-blue btn-block" onClick={closeModal}>
        Got it
      </button>
    </div>
  );
}

function LogoutModal() {
  const { closeModal } = useAppStore();

  const handleLogout = useLogout();
  return (
    <div className="col center" style={{ gap: 12, textAlign: "center" }}>
      <div
        className="feature-ic"
        style={{ background: "rgba(243,106,70,.14)" }}
      >
        <Icon n="logout" c="var(--coral-ink)" />
      </div>
      <div className="b7 t20">Log out?</div>
      <div className="muted t14">
        You&apos;ll need to sign back in to access your account.
      </div>
      <div className="row gap10 wfull">
        <button className="btn btn-ghost grow" onClick={closeModal}>
          Cancel
        </button>
        <button
          className="btn btn-red grow"
          onClick={() => {
            handleLogout();
            closeModal();
          }}
        >
          Log out
        </button>
      </div>
    </div>
  );
}

/** The panel behind tapping a conversation's header — everything X's own chat-info
    screen shows (avatar, name, a row of quick actions) minus the two actions this
    app has no calling feature for. The live ring mirrors the one live creators
    already wear on their stage thumbnail (D-live-stream), so a subscriber can tell
    from the avatar alone whether this person is on air right now. */
function ChatInfoModal({ c = CREATORS[0] }: { c?: Creator }) {
  const navigate = useNavigate();
  const { closeModal, block, openModal, toast } = useAppStore();
  const goLive = () => {
    closeModal();
    navigate(`/live/${c.handle}`);
  };
  return (
    <div className="col gap16">
      <div className="col center" style={{ gap: 4, textAlign: "center" }}>
        <Avatar
          name={c.name}
          size={88}
          ring={c.live ? "var(--coral)" : undefined}
          onClick={c.live ? goLive : undefined}
        />
        <div className="b7 t20 row gap6" style={{ marginTop: 10 }}>
          {c.name} <Verified s={15} />
        </div>
        <div className="muted t14">
          @{c.handle}
          {c.live && <span className="coral"> · Live now</span>}
        </div>
        <div className="row gap16" style={{ marginTop: 14 }}>
          <button
            className="col center gap6"
            onClick={() => {
              closeModal();
              navigate(`/creator/${c.handle}`);
            }}
          >
            <span className="feature-ic" style={{ background: "var(--fill)" }}>
              <Icon n="user" s={18} solid />
            </span>
            <span className="t12 muted">Profile</span>
          </button>
          <button
            className="col center gap6"
            onClick={() => {
              closeModal();
              openModal("tip", c);
            }}
          >
            <span className="feature-ic" style={{ background: "var(--fill)" }}>
              <Icon n="dollar" s={18} solid />
            </span>
            <span className="t12 muted">Tip</span>
          </button>
        </div>
      </div>
      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <LinkRow
          label="Mute conversation"
          onClick={() => toast("Conversation muted")}
        />
        <hr className="divider" />
        <LinkRow
          label="Report conversation"
          danger
          onClick={() =>
            toast("Report submitted — Trust & Safety will review", "ok")
          }
        />
        <hr className="divider" />
        <LinkRow
          label={`Block @${c.handle}`}
          danger
          onClick={() => {
            closeModal();
            block(c.handle);
          }}
        />
      </div>
      <div>
        <div className="up muted" style={{ marginBottom: 10 }}>
          Shared media
        </div>
        <div className="row gap8">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                width: 84,
                height: 84,
                borderRadius: 10,
                overflow: "hidden",
                position: "relative",
                flex: "none",
              }}
            >
              <Photo
                sizes="84px"
                src={mediaFor(poolFor(c.handle), i)}
                seed={`ci${c.id}${i}`}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
// Real-ified against the real preferences catalog instead of the mock
// PREF_CATS list + S.preferences/S.setPreferences local-only store (which
// never called an API — a "saved" selection would evaporate on another
// device or a cleared localStorage). Same GET .../all, GET .../my, POST
// add, DELETE remove pattern settings-preferences.tsx's real Interests
// page already proved — this is the onboarding-moment version of the same
// real catalog, not a second disconnected one.
//
// Went through a real back-and-forth on preferenceId: one /all payload
// showed { imageUrl, preferenceName } with no id, which briefly looked
// like a genuine backend gap and disabled save/toggle here over it. A
// follow-up full payload confirmed the id is back — { imageUrl,
// preferenceId, preferenceName } — so this is real end to end again,
// keyed on preferenceId per POST .../add's own schema. imageUrl is a
// literal emoji character (not a URL) either way — rendered as text.
// Design's original mock (PREF_CATS + local-only useState) is preserved
// commented out below, in case it's wanted again.
interface Preference {
  preferenceId: number;
  preferenceName: string;
  imageUrl?: string;
}

function extractPreferenceList(raw: unknown): Preference[] {
  const data = (raw as { data?: unknown } | undefined)?.data;
  if (Array.isArray(data)) return data as Preference[];
  const nested = (data as { preferenceResponses?: unknown; content?: unknown } | undefined);
  if (Array.isArray(nested?.preferenceResponses)) return nested.preferenceResponses as Preference[];
  if (Array.isArray(nested?.content)) return nested.content as Preference[];
  return [];
}

function PreferencesModal() {
  const { closeModal } = useAppStore();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const queryClient = useQueryClient();

  const { data: allData, isLoading } = useFetchAllPreferences(userObject);
  const { data: myData } = useFetchMyPreferences(userObject);
  const addPreferences = useAddPreferences();
  const removePreferences = useRemovePreferences();

  const all = extractPreferenceList(allData);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  useEffect(() => {
    setSelected(new Set(extractPreferenceList(myData).map((p) => p.preferenceId)));
  }, [myData]);

  const credentialRequest = {
    email: userObject?.email,
    role: userObject?.role,
    usid: userObject?.usid,
  };

  const toggle = (preferenceId: number) => {
    const isSelected = selected.has(preferenceId);
    setSelected((prev) => {
      const next = new Set(prev);
      if (isSelected) next.delete(preferenceId);
      else next.add(preferenceId);
      return next;
    });
    const revert = () =>
      setSelected((prev) => {
        const next = new Set(prev);
        if (isSelected) next.add(preferenceId);
        else next.delete(preferenceId);
        return next;
      });
    const onSettled = () =>
      queryClient.invalidateQueries({ queryKey: ["GetMyPreferences"] });
    if (isSelected) {
      removePreferences.mutate(
        { credentialRequest, preferenceIds: [preferenceId] },
        { onError: revert, onSettled },
      );
    } else {
      addPreferences.mutate(
        { credentialRequest, preferenceIds: [preferenceId] },
        { onError: revert, onSettled },
      );
    }
  };

  return (
    <div className="col gap20">
      <div className="col gap6">
        <span className="display t24">What are you into?</span>
        <span className="muted t14">
          Pick topics you enjoy and we'll use them to personalise your feed and
          recommend creators. You can update these anytime in Settings.
        </span>
      </div>

      {isLoading && <div className="muted t13">Loading…</div>}

      <div
        className="grid gap10"
        style={{ gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))" }}
      >
        {all.map((p) => {
          const on = selected.has(p.preferenceId);
          return (
            <button
              key={p.preferenceId}
              className="row gap8"
              style={{
                padding: "11px 14px",
                borderRadius: 12,
                justifyContent: "flex-start",
                background: on ? "var(--blue-a3)" : "var(--fill)",
                border: `1.5px solid ${on ? "var(--blue)" : "transparent"}`,
                fontWeight: on ? 600 : 400,
                transition: "background .12s, border-color .12s",
              }}
              aria-pressed={on}
              onClick={() => toggle(p.preferenceId)}
            >
              <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>
                {p.imageUrl}
              </span>
              <span className="t13">{p.preferenceName}</span>
              {on && <span className="sr-only">(selected)</span>}
            </button>
          );
        })}
      </div>

      <div
        className="row gap10"
        style={{ justifyContent: "flex-end", flexWrap: "wrap", marginTop: 4 }}
      >
        <button className="btn btn-blue btn-sm" onClick={closeModal}>
          Done
        </button>
      </div>
    </div>
  );
}

// Design's original mock, preserved — PREF_CATS + local-only useState, no
// API involved. Not rendered; PreferencesModal above replaced it.
//
// const PREF_CATS = [
//   { id: "lifestyle", label: "Lifestyle", emoji: "🌿" },
//   { id: "fitness", label: "Fitness", emoji: "💪" },
//   { id: "travel", label: "Travel", emoji: "✈️" },
//   { id: "beauty", label: "Beauty", emoji: "💄" },
//   { id: "music", label: "Music", emoji: "🎵" },
//   { id: "gaming", label: "Gaming", emoji: "🎮" },
//   { id: "comedy", label: "Comedy", emoji: "😂" },
//   { id: "art", label: "Art", emoji: "🎨" },
//   { id: "tech", label: "Tech", emoji: "💻" },
//   { id: "cooking", label: "Cooking", emoji: "🍳" },
//   { id: "education", label: "Education", emoji: "📚" },
//   { id: "dance", label: "Dance", emoji: "💃" },
//   { id: "podcasts", label: "Podcasts", emoji: "🎙️" },
//   { id: "live", label: "Live Streams", emoji: "🔴" },
//   { id: "fashion", label: "Fashion", emoji: "👗" },
//   { id: "adult", label: "Adult", emoji: "🔞" },
// ];
//
// function MockPreferencesModal() {
//   const closeModal = useAppStore((s) => s.closeModal);
//   const [selected, setSelected] = useState<string[]>([]);
//   const toggle = (id: string) =>
//     setSelected((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
//   return (
//     <div className="col gap20">
//       <div className="col gap6">
//         <span className="display t24">What are you into?</span>
//         <span className="muted t14">
//           Pick topics you enjoy and we'll use them to personalise your feed and
//           recommend creators. You can update these anytime in Settings.
//         </span>
//       </div>
//       <div className="grid gap10" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))" }}>
//         {PREF_CATS.map((cat) => {
//           const on = selected.includes(cat.id);
//           return (
//             <button key={cat.id} className="row gap8" style={{
//               padding: "11px 14px", borderRadius: 12, justifyContent: "flex-start",
//               background: on ? "var(--blue-a3)" : "var(--fill)",
//               border: `1.5px solid ${on ? "var(--blue)" : "transparent"}`,
//               fontWeight: on ? 600 : 400, transition: "background .12s, border-color .12s",
//             }} aria-pressed={on} onClick={() => toggle(cat.id)}>
//               <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>{cat.emoji}</span>
//               <span className="t13">{cat.label}</span>
//               {on && <span className="sr-only">(selected)</span>}
//             </button>
//           );
//         })}
//       </div>
//       {selected.length > 0 && (
//         <div className="t13 muted" aria-live="polite">
//           {selected.length} interest{selected.length === 1 ? "" : "s"} selected
//         </div>
//       )}
//       <div className="row gap10" style={{ justifyContent: "flex-end", flexWrap: "wrap", marginTop: 4 }}>
//         <button className="btn btn-ghost btn-sm" onClick={closeModal}>Skip for now</button>
//         <button className="btn btn-blue btn-sm" onClick={closeModal}>
//           {selected.length > 0 ? `Save ${selected.length} interest${selected.length === 1 ? "" : "s"}` : "Continue"}
//         </button>
//       </div>
//     </div>
//   );
// }
