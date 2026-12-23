const SECTION_START = /\r\n(?=m=)/;
const MID = /\r\na=mid:([^\r\n]+)/;
const RECEIVES = /\r\na=recvonly(?:\r\n|$)/;
const REFLEXIVE_CANDIDATE = /a=candidate:[^\r\n]* typ srflx[^\r\n]*\r\n/g;

// Chime picks its Unified Plan parser by looking for "mozilla" in the origin line
export const asUnifiedPlan = (sdp: string) =>
  sdp.includes("mozilla") ? sdp : sdp.replace("o=-", "o=mozilla-chrome");

export const withoutReflexiveCandidates = (sdp: string) => sdp.replace(REFLEXIVE_CANDIDATE, "");

export function videoSections(sdp: string): { mid: string; receives: boolean }[] {
  return sdp
    .split(SECTION_START)
    .filter((section) => section.startsWith("m=video"))
    .map((section) => ({ mid: MID.exec(section)?.[1] ?? "", receives: RECEIVES.test(section) }));
}
