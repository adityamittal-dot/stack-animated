"""Generate Stack Animated brand assets as SVG (render with rsvg-convert)."""
C = dict(bg0="#070B18", bg1="#121B3A", cyan="#22D3EE", blue="#3B82F6", violet="#8B5CF6",
         ink="#E6EDF7", mute="#8A97B4", amber="#FBBF24")

def shade(hex_, f):
    h = hex_.lstrip('#'); r, g, b = (int(h[i:i+2], 16) for i in (0, 2, 4))
    if f >= 1: r, g, b = (int(c + (255 - c) * (f - 1)) for c in (r, g, b))
    else: r, g, b = (int(c * f) for c in (r, g, b))
    return f"#{r:02X}{g:02X}{b:02X}"

def slab(cx, cy, w, t, col, extra=""):
    h = w * 0.5
    top = f"{cx-w},{cy} {cx},{cy-h} {cx+w},{cy} {cx},{cy+h}"
    left = f"{cx-w},{cy} {cx},{cy+h} {cx},{cy+h+t} {cx-w},{cy+t}"
    right = f"{cx},{cy+h} {cx+w},{cy} {cx+w},{cy+t} {cx},{cy+h+t}"
    return (f'<polygon points="{left}" fill="{shade(col,0.62)}"/>'
            f'<polygon points="{right}" fill="{shade(col,0.45)}"/>'
            f'<polygon points="{top}" fill="{shade(col,1.12)}" {extra}/>')

def ghost(cx, cy, w, t):
    h = w * 0.5
    pts = f"{cx-w},{cy} {cx},{cy-h} {cx+w},{cy} {cx},{cy+h}"
    return f'<polygon points="{pts}" fill="none" stroke="{C["cyan"]}" stroke-opacity="0.55" stroke-width="{w*0.03:.1f}" stroke-dasharray="{w*0.09:.1f} {w*0.07:.1f}" stroke-linejoin="round"/>'

def mark(cx, cy, s):
    """The icon: two stacked slabs + a top slab lifting off (with its ghost + motion ticks)."""
    w, t = 195 * s, 38 * s
    yb, ym, yt = cy + 118 * s, cy + 28 * s, cy - 168 * s
    ticks = "".join(
        f'<line x1="{cx+dx*s}" y1="{yt+(62+o)*s}" x2="{cx+dx*s}" y2="{yt+(100+o)*s}" stroke="{C["cyan"]}" stroke-opacity="{op}" stroke-width="{10*s:.1f}" stroke-linecap="round"/>'
        for dx, o, op in ((-150, 0, .5), (-75, 20, .75), (75, 20, .75), (150, 0, .5)))
    return (slab(cx, yb, w, t, C["violet"]) + slab(cx, ym, w, t, C["blue"]) +
            ghost(cx, ym - 88 * s, w, t) + ticks + slab(cx, yt, w, t, C["cyan"]))

def defs():
    return (f'<defs><radialGradient id="g" cx="50%" cy="38%" r="75%">'
            f'<stop offset="0" stop-color="{C["bg1"]}"/><stop offset="1" stop-color="{C["bg0"]}"/></radialGradient>'
            f'<pattern id="dots" width="40" height="40" patternUnits="userSpaceOnUse">'
            f'<circle cx="2" cy="2" r="2" fill="#2A3760" fill-opacity="0.55"/></pattern>'
            f'<radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="{C["blue"]}" stop-opacity="0.35"/>'
            f'<stop offset="1" stop-color="{C["blue"]}" stop-opacity="0"/></radialGradient></defs>')

def logo():
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">{defs()}'
            f'<rect width="800" height="800" fill="url(#g)"/><circle cx="400" cy="420" r="300" fill="url(#glow)"/>'
            f'{mark(400, 425, 1.0)}</svg>')

def watermark():
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 800 800">'
            f'{mark(400, 430, 1.25)}</svg>')

def node(x, y, label, col):
    return (f'<rect x="{x-95}" y="{y-34}" width="190" height="68" rx="14" fill="#0E1630" stroke="{col}" stroke-opacity="0.7" stroke-width="3"/>'
            f'<text x="{x}" y="{y+10}" text-anchor="middle" font-family="JetBrainsMono NF" font-weight="700" font-size="28" fill="{col}">{label}</text>')

def arrow(x1, y1, x2, y2, col):
    return (f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-opacity="0.45" stroke-width="3" stroke-dasharray="10 8" marker-end="url(#ah)"/>')

def banner():
    W, H = 2560, 1440
    ah = f'<marker id="ah" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="{C["mute"]}"/></marker>'
    # decorative system diagram outside the 1546x423 safe area (seen on TV/desktop)
    deco = (node(230, 420, "client", C["cyan"]) + node(230, 1020, "browser", C["cyan"]) +
            node(2330, 420, "cache", C["amber"]) + node(2330, 1020, "database", C["violet"]) +
            arrow(325, 440, 560, 600, C["mute"]) + arrow(325, 1000, 560, 860, C["mute"]) +
            arrow(2000, 600, 2230, 440, C["mute"]) + arrow(2000, 860, 2230, 1000, C["mute"]))
    cy = 720
    TX = 900
    chips, x = ["System Design", "Networking", "Databases", "Algorithms"], 0
    chip_svg, widths = "", [len(c) * 17.5 + 56 for c in chips]
    total = sum(widths) + 18 * (len(chips) - 1); x = TX  # left aligned with text block
    for c, wd in zip(chips, widths):
        chip_svg += (f'<rect x="{x}" y="{cy+78}" width="{wd}" height="46" rx="23" fill="#111C3B" stroke="#2B3A66" stroke-width="2"/>'
                     f'<text x="{x+wd/2}" y="{cy+109}" text-anchor="middle" font-family="Adwaita Sans" font-weight="600" font-size="22" fill="{C["ink"]}" fill-opacity="0.9">{c}</text>')
        x += wd + 18
    text = (f'<text x="{TX}" y="{cy-22}" font-family="JetBrainsMono NF" font-weight="700" font-size="104" fill="{C["ink"]}" letter-spacing="-5">Stack<tspan fill="{C["cyan"]}">.</tspan>Animated</text>'
            f'<text x="{TX+3}" y="{cy+42}" font-family="Adwaita Sans" font-weight="500" font-size="38" fill="{C["mute"]}">How software really works, <tspan fill="{C["cyan"]}" font-weight="700">animated.</tspan></text>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">'
            f'{defs().replace("</defs>", ah + "</defs>")}'
            f'<rect width="{W}" height="{H}" fill="url(#g)"/><rect width="{W}" height="{H}" fill="url(#dots)"/>'
            f'<ellipse cx="1280" cy="720" rx="900" ry="380" fill="url(#glow)"/>{deco}'
            f'{mark(735, 735, 0.6)}{text}{chip_svg}</svg>'), total

if __name__ == "__main__":
    open("logo.svg", "w").write(logo()); open("watermark.svg", "w").write(watermark())
    b, tot = banner(); open("banner.svg", "w").write(b); print("chips width", tot)
