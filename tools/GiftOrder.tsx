import * as React from "react"
import { useState, useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { addPropertyControls, ControlType } from "framer"

// Gift voucher order window. Opens from its own button, or from any link on the
// site that points to "/#gift" (menu, footer, mobile menu, Facebook links).
// Sends the order to n8n in the Tally format and moves the buyer to their card.
const INK = "#14110E"
const PAPER = "#F5EFE5"
const MIST = "#C9BEB1"
const COPPER = "#B88755"
const LINE = "rgba(201,190,177,0.22)"
const FONT = 'Heebo, "Heebo Placeholder", sans-serif'
const SERIF = '"Frank Ruhl Libre", "Frank Ruhl Libre Placeholder", serif'
const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const SENDERS = ["אני אשלח בעצמי", "שירן ישלח"]

// only one mounted instance owns the global link listener and the window
let owner: object | null = null

interface Props {
    label: string
    headless: boolean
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
const isGiftLink = (href: string) => /(^|\/)#gift$|\/gift\/?$/.test(href)

const CSS = `
.go-back{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.62);display:flex;align-items:flex-end;justify-content:center;direction:rtl;font-family:${FONT}}
.go-box{width:100%;max-width:440px;max-height:88vh;overflow-y:auto;overscroll-behavior:contain;background:#1A1612;color:${PAPER};border-top:1px solid ${COPPER};padding:12px 16px calc(16px + env(safe-area-inset-bottom));box-sizing:border-box;outline:none}
@media (min-width:700px){.go-back{align-items:center}.go-box{border:1px solid ${COPPER};padding:18px 22px 22px;max-height:90vh}}
.go-head{display:flex;justify-content:space-between;align-items:center}
.go-title{font-family:${SERIF};font-size:21px;font-weight:700;line-height:1.2}
.go-x{min-width:44px;min-height:44px;margin-inline-end:-10px;background:none;border:0;color:${MIST};font-size:22px;cursor:pointer;touch-action:manipulation}
.go-sub{font-size:12.5px;color:${MIST};line-height:1.4;margin-top:-4px}
.go-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.go-f{min-width:0}
.go-row2{display:grid;grid-template-columns:2fr 3fr;gap:8px}
.go-l{display:block;font-size:12.5px;color:${MIST};margin:9px 0 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.go-i{width:100%;box-sizing:border-box;background:${INK};color:${PAPER};border:1px solid ${LINE};padding:8px 10px;font-family:${FONT};font-size:16px;line-height:1.3;border-radius:0;direction:rtl;resize:none}
.go-seg{display:flex;gap:4px}
.go-s{flex:1;min-width:0;min-height:44px;padding:0 2px;background:transparent;font-family:${FONT};font-size:14px;cursor:pointer;touch-action:manipulation;white-space:nowrap}
.go-err{margin-top:10px;color:#E8A79C;font-size:13px}
.go-go{margin-top:14px;width:100%;min-height:46px;background:${COPPER};color:${INK};border:0;font-family:${FONT};font-size:16px;font-weight:700;cursor:pointer;touch-action:manipulation}
.go-trig{width:100%;min-height:50px;padding:12px 26px;background:${COPPER};color:${INK};border:0;font-family:${FONT};font-size:16px;font-weight:700;cursor:pointer;touch-action:manipulation}
.go-root input:focus-visible,.go-root textarea:focus-visible,.go-root button:focus-visible{outline:2px solid ${COPPER};outline-offset:2px}
`

/**
 * @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight auto
 */
export default function GiftOrder(props: Props) {
    const { label, headless, endpoint, cardBase, style } = props
    const [open, setOpen] = useState(false)
    const [mounted, setMounted] = useState(false)
    const [isOwner, setIsOwner] = useState(false)
    const [f, setF] = useState({ buyer: "", phone: "", to: "", msg: "", sign: "בשמי", sender: SENDERS[0], toPhone: "" })
    const [err, setErr] = useState("")
    const [busy, setBusy] = useState(false)
    const trigger = useRef<HTMLButtonElement>(null)
    const dialog = useRef<HTMLDivElement>(null)
    const back = useRef<HTMLElement | null>(null)

    useEffect(() => {
        setMounted(true)
        const me = {}
        if (owner) return
        owner = me
        setIsOwner(true)
        const onClick = (e: MouseEvent) => {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return
            const a = (e.target as Element)?.closest?.("a")
            if (!a || !isGiftLink(a.getAttribute("href") || "")) return
            e.preventDefault()
            back.current = a
            setOpen(true)
        }
        document.addEventListener("click", onClick, true)
        if (location.hash === "#gift") setOpen(true)
        return () => {
            document.removeEventListener("click", onClick, true)
            if (owner === me) owner = null
        }
    }, [])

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
            ;(back.current || trigger.current)?.focus()
            back.current = null
        }
    }, [open])

    const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }))
    const shiran = f.sender === SENDERS[1]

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
            window.location.href = cardBase + "?o=1&t=" + Date.now() + "&c=" + code + "&n=" + enc(to) + "&f=" + enc(buyer) + "&a=" + enc(f.sign) + "&m=" + enc(msg)
        } catch (x) {
            setBusy(false)
            setErr("משהו לא עבר. אפשר לנסות שוב, או לכתוב לי בוואטסאפ.")
        }
    }

    const seg = (key: string, id: string, opts: string[], shown: string[]) => (
        <div role="radiogroup" aria-labelledby={id} className="go-seg">
            {opts.map((o, i) => {
                const on = (f as any)[key] === o
                return (
                    <button type="button" role="radio" aria-checked={on} key={o} onClick={() => set(key, o)} className="go-s"
                        style={{ color: on ? PAPER : MIST, border: "1px solid " + (on ? COPPER : LINE) }}>{shown[i]}</button>
                )
            })}
        </div>
    )

    const sheet = (
        <div className="go-back go-root" onClick={() => !busy && setOpen(false)}>
            <div role="dialog" aria-modal="true" aria-labelledby="go-t" className="go-box" ref={dialog} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
                <div className="go-head">
                    <div id="go-t" className="go-title">שובר מתנה זוגי</div>
                    <button type="button" aria-label="סגירה" className="go-x" onClick={() => setOpen(false)}>×</button>
                </div>
                <div className="go-sub">ארוחת שף לזוג, ללא הגבלת זמן. התשלום אחרי הערב, ישירות מולי.</div>
                <form onSubmit={submit} noValidate>
                    <div className="go-row">
                        <div className="go-f">
                            <label className="go-l" htmlFor="go-buyer">השם שלך</label>
                            <input id="go-buyer" name="buyer" className="go-i" autoComplete="name" value={f.buyer} onChange={(e) => set("buyer", e.target.value)} />
                        </div>
                        <div className="go-f">
                            <label className="go-l" htmlFor="go-phone">הטלפון שלך</label>
                            <input id="go-phone" name="phone" className="go-i" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} />
                        </div>
                    </div>
                    <div className={shiran ? "go-row" : ""}>
                        <div className="go-f">
                            <label className="go-l" htmlFor="go-to">למי המתנה?</label>
                            <input id="go-to" name="recipient" className="go-i" autoComplete="off" value={f.to} onChange={(e) => set("to", e.target.value)} />
                        </div>
                        {shiran && (
                            <div className="go-f">
                                <label className="go-l" htmlFor="go-tophone">הטלפון שלו/ה</label>
                                <input id="go-tophone" name="recipient-phone" className="go-i" type="tel" inputMode="tel" autoComplete="off" value={f.toPhone} onChange={(e) => set("toPhone", e.target.value)} />
                            </div>
                        )}
                    </div>
                    <label className="go-l" htmlFor="go-msg">הברכה שלך (עד 3 שורות)</label>
                    <textarea id="go-msg" name="message" className="go-i" autoComplete="off" rows={2} maxLength={160} value={f.msg} onChange={(e) => set("msg", e.target.value)} />
                    <div className="go-row2">
                        <div className="go-f">
                            <span id="go-sign-l" className="go-l">חתימה</span>
                            {seg("sign", "go-sign-l", ["בשמי", "אנונימי"], ["בשמי", "אנונימי"])}
                        </div>
                        <div className="go-f">
                            <span id="go-sender-l" className="go-l">מי שולח?</span>
                            {seg("sender", "go-sender-l", SENDERS, ["אני", "שירנסקי מארח"])}
                        </div>
                    </div>
                    {err && <div role="alert" aria-live="polite" className="go-err">{err}</div>}
                    <button type="submit" disabled={busy} className="go-go" style={{ opacity: busy ? 0.7 : 1 }}>
                        {busy ? "שולח…" : "לשליחת ההזמנה"}
                    </button>
                </form>
            </div>
        </div>
    )

    return (
        <div className="go-root" style={{ ...style, direction: "rtl" }}>
            <style>{CSS}</style>
            {!headless && (
                <button ref={trigger} type="button" aria-haspopup="dialog" className="go-trig" onClick={() => setOpen(true)}>{label}</button>
            )}
            {open && mounted && isOwner && createPortal(sheet, document.body)}
        </div>
    )
}

GiftOrder.defaultProps = {
    label: "הזמנת שובר מתנה",
    headless: false,
    endpoint: "https://n8n.shiranski.com/webhook/site-gift-4r8t2k",
    cardBase: "https://gift.shiranski.com/",
}

addPropertyControls(GiftOrder, {
    label: { type: ControlType.String, title: "Label", defaultValue: "הזמנת שובר מתנה" },
    headless: { type: ControlType.Boolean, title: "Hidden", defaultValue: false },
    endpoint: { type: ControlType.String, title: "Endpoint", defaultValue: "https://n8n.shiranski.com/webhook/site-gift-4r8t2k" },
    cardBase: { type: ControlType.String, title: "Card", defaultValue: "https://gift.shiranski.com/" },
})
