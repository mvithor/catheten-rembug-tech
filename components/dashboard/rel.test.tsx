import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Rel } from "./rel";

describe("rel panel samping ciut", () => {
  it("memakai grup bernama group/butir agar sorot tidak menular dari leluhur Sidebar", () => {
    const html = renderToStaticMarkup(<Rel pathname="/" menunggu={2} whatsapp={true} />);

    expect(html).toContain("group/butir");
    expect(html).toContain("group-hover/butir:bg-card");
    expect(html).toContain("group-active/butir:bg-accent");
    expect(html).toContain("group-hover/butir:bg-zaitun-800");
    expect(html).toContain("group-active/butir:bg-zaitun-800");
    expect(html).not.toMatch(/(?:^|[\s"])group(?=$|[\s"])/);
    expect(html).not.toMatch(/group-(?:hover|active):/);
  });

  it("memberi jarak 4 px antar item dan menandai hanya rute aktif", () => {
    const html = renderToStaticMarkup(<Rel pathname="/cek" menunggu={3} whatsapp={false} />);

    expect(html).toContain("gap-1");
    expect(html.match(/bg-pucuk-300/g)).toHaveLength(1);
    expect(html).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/cek"/);
  });
});
