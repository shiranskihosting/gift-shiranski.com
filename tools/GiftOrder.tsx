import * as React from "react"
import { useState, useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { addPropertyControls, ControlType } from "framer"

// Gift voucher order: a button that opens a styled sheet, sends the order to the
// n8n webhook (same format as the Tally form) and moves the buyer to their card.
const INK = "#14110E"
const PAPER = "#F5EFE5"
const MIST = "#C9BEB1"
const COPPER = "#B88755"
const LINE = "rgba(201,190,177,0.22)"
const FONT = 'Heebo, "Heebo Placeholder", sans-serif'
const SERIF = '"Frank Ruhl Libre", "Frank Ruhl Libre Placeholder", serif'
const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

interface Props {
    label: string
    endpoint: string
    cardBase: string
    style?: React.CSSProperties
}

function makeCode() {
    let c = ""
    const r = new Uint32Array(6)
    if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(r)
    else for (let i = 0; i < 6; i++) r[i] = Math.floor(Math.random() * 1e9)
    for (let i = 0; i < 6; i++) c += ABC[r[i] % ABC.length]
    return c
}
const digits = (s: string) => s.replace(/\D/g, "")
const noDash = (s: string) => s.replace(/[‐-―-]/g, " ").replace(/[ \t]+/g, " ").trim()

/**
 * @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight auto
 */
export default function GiftOrder(props: Props) {
    const { label, endpoint, cardBase, style } = props
    const [open, setOpen] = useState(false)
    const [mounted, setMounted] = useState(false)
    const [f, setF] = useState({ buyer: "", phone: "", to: "", msg: "", sign: "בשמי", sender: "אני אשלח בעצמי", toPhone: "" })
    const [err, setErr] = useState("")
    const [busy, setBusy] = useState(false)
    const trigger = useRef<HTMLButtonElement>(null)
    const dialog = useRef<HTMLDivElement>(null)

    useEffect(() => setMounted(true), [])
    useEffect(() => {
        if (!open) return
        const prev = document.body.style.overflow
        document.body.style.overflow = "hidden"
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
        window.addEventListener("keydown", onKey)
        dialog.current?.focus()
        return () => {
            document.body.style.overflow = prev
            window.removeEventListener("keydown", onKey)
            trigger.current?.focus()
        }
    }, [open])

    const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }))
    const shiran = f.sender === "שירן ישלח"

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        setErr("")
        const buyer = noDash(f.buyer), to = noDash(f.to), msg = noDash(f.msg).slice(0, 160)
        if (!buyer || !to) return setErr("חסר שם: שלך ושל מקבל המתנה")
        if (digits(f.phone).length < 9) return setErr("מספר הטלפון שלך לא נראה תקין")
        if (shiran && digits(f.toPhone).length < 9) return setErr("חסר הטלפון של מקבל המתנה")
        setBusy(true)
        const code = makeCode()
        const fields = [
            { label: "השם שלך", value: buyer },
            { label: "הטלפון שלך", value: f.phone },
            { label: "למי המתנה?", value: to },
            { label: "הברכה שלך", value: msg },
            { label: "איך לחתום על הברכה?", value: f.sign },
            { label: "מי שולח את הכרטיס?", value: f.sender },
            { label: "הטלפון של מקבל המתנה", value: shiran ? f.toPhone : "" },
        ]
        try {
            const r = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ eventType: "SITE_ORDER", data: { submissionId: code, responseId: code, fields } }),
            })
            if (!r.ok) throw new Error(String(r.status))
            const enc = encodeURIComponent
            const url = cardBase + "?o=1&c=" + code + "&n=" + enc(to) + "&f=" + enc(buyer) + "&a=" + enc(f.sign) + "&m=" + enc(msg)
            window.location.href = url
        } catch (x) {
            setBusy(false)
            setErr("משהו לא עבר. אפשר לנסות שוב, או לכתוב לי בוואטסאפ.")
        }
    }

    const input: React.CSSProperties = {
        width: "100%", boxSizing: "border-box", background: INK, color: PAPER, border: "1px solid " + LINE,
        padding: "12px 14px", fontFamily: FONT, fontSize: 16, borderRadius: 0, direction: "rtl",
    }
    const lab: React.CSSProperties = { display: "block", fontSize: 14, color: MIST, margin: "14px 0 6px" }
    const seg = (key: string, opts: string[], shown: string[]) => (
        <div role="radiogroup" aria-labelledby={"g-" + key + "-l"} style={{ display: "flex", gap: 8 }}>
            {opts.map((o, i) => {
                const on = (f as any)[key] === o
                return (
                    <button type="button" role="radio" aria-checked={on} key={o} onClick={() => set(key, o)}
                        style={{ flex: 1, minHeight: 44, background: "transparent", color: on ? PAPER : MIST, fontFamily: FONT, fontSize: 15,
                            border: "1px solid " + (on ? COPPER : LINE), cursor: "pointer", touchAction: "manipulation" }}>{shown[i]}</button>
                )
            })}
        </div>
    )

    const sheet = (
        <div onClick={() => !busy && setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.65)",
            display: "flex", alignItems: "flex-end", justifyContent: "center", fontFamily: FONT, direction: "rtl" }} className="gift-o">
            <div role="dialog" aria-modal="true" aria-label="הזמנת שובר מתנה זוגי" onClick={(e) => e.stopPropagation()} ref={dialog} tabIndex={-1}
                style={{ width: "100%", maxWidth: 520, maxHeight: "92vh", overflowY: "auto", background: "#1A1612", color: PAPER,
                    borderTop: "1px solid " + COPPER, padding: "18px 22px calc(24px + env(safe-area-inset-bottom))", boxSizing: "border-box", overscrollBehavior: "contain", outline: "none" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ fontFamily: SERIF, fontSize: 26, fontWeight: 700 }}>שובר מתנה זוגי</div>
                    <button type="button" aria-label="סגירה" onClick={() => setOpen(false)}
                        style={{ minWidth: 44, minHeight: 44, background: "none", border: "none", color: MIST, fontSize: 24, cursor: "pointer" }}>×</button>
                </div>
                <div style={{ fontSize: 14, color: MIST }}>הכרטיס מוכן מיד אחרי השליחה. התשלום אחרי הערב, ישירות מולי.</div>

                <form onSubmit={submit} noValidate>
                <label style={lab} htmlFor="g-buyer">השם שלך</label>
                <input id="g-buyer" name="buyer" style={input} autoComplete="name" value={f.buyer} onChange={(e) => set("buyer", e.target.value)} />
                <label style={lab} htmlFor="g-phone">הטלפון שלך <span style={{ fontSize: 12 }}>(לא יופיע בכרטיס)</span></label>
                <input id="g-phone" name="phone" style={input} type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} />
                <label style={lab} htmlFor="g-to">למי המתנה?</label>
                <input id="g-to" name="recipient" autoComplete="off" style={input} value={f.to} onChange={(e) => set("to", e.target.value)} />
                <label style={lab} htmlFor="g-msg">הברכה שלך <span style={{ fontSize: 12 }}>(עד 3 שורות)</span></label>
                <textarea id="g-msg" name="message" autoComplete="off" rows={3} maxLength={160} style={{ ...input, resize: "none" }} value={f.msg} onChange={(e) => set("msg", e.target.value)} />
                <span id="g-sign-l" style={lab}>חתימה</span>
                {seg("sign", ["בשמי", "אנונימי"], ["בשמי", "אנונימי"])}
                <span id="g-sender-l" style={lab}>מי שולח את הכרטיס?</span>
                {seg("sender", ["אני אשלח בעצמי", "שירן ישלח"], ["אני", "שירן"])}
                {shiran && (
                    <>
                        <label style={lab} htmlFor="g-tophone">הטלפון של מקבל המתנה</label>
                        <input id="g-tophone" name="recipient-phone" autoComplete="off" style={input} type="tel" inputMode="tel" value={f.toPhone} onChange={(e) => set("toPhone", e.target.value)} />
                    </>
                )}
                {err && <div role="alert" aria-live="polite" style={{ marginTop: 14, color: "#E8A79C", fontSize: 14 }}>{err}</div>}
                <button type="submit" disabled={busy}
                    style={{ marginTop: 20, width: "100%", minHeight: 50, background: COPPER, color: INK, border: "none", fontFamily: FONT,
                        fontSize: 17, fontWeight: 700, cursor: busy ? "default" : "pointer", opacity: busy ? 0.7 : 1 }}>
                    {busy ? "שולח…" : "לשליחת ההזמנה"}
                </button>
                </form>
            </div>
        </div>
    )

    return (
        <div className="gift-o" style={{ ...style, direction: "rtl" }}>
            <style>{`.gift-o input:focus-visible,.gift-o textarea:focus-visible,.gift-o button:focus-visible{outline:2px solid ${COPPER};outline-offset:2px}`}</style>
            <button ref={trigger} type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}
                style={{ width: "100%", minHeight: 52, padding: "14px 30px", background: COPPER, color: INK, border: "none",
                    fontFamily: FONT, fontSize: 17, fontWeight: 700, cursor: "pointer", touchAction: "manipulation" }}>{label}</button>
            {open && mounted && createPortal(sheet, document.body)}
        </div>
    )
}

GiftOrder.defaultProps = {
    label: "הזמנת שובר מתנה",
    endpoint: "https://n8n.shiranski.com/webhook/site-gift-4r8t2k",
    cardBase: "https://gift.shiranski.com/",
}

addPropertyControls(GiftOrder, {
    label: { type: ControlType.String, title: "Label", defaultValue: "הזמנת שובר מתנה" },
    endpoint: { type: ControlType.String, title: "Endpoint", defaultValue: "https://n8n.shiranski.com/webhook/site-gift-4r8t2k" },
    cardBase: { type: ControlType.String, title: "Card", defaultValue: "https://gift.shiranski.com/" },
})
