"use client";
import { useMemo, useState } from "react";
import { Phone } from "lucide-react";
import { callHref } from "@/lib/phone";
import { directoryMatcher } from "@/lib/directory-search";
import { DirectorySearch } from "./directory-search";

export type LeaderMember = { id:string; excel_id:string; member_name:string; mobile_number:string; group?:{group_number:string}|null };
export function LeaderMemberList({ members, ownMemberId }: { members: LeaderMember[]; ownMemberId?: string }) {
  const [query,setQuery]=useState("");
  const filtered = useMemo(() => {
    const matches = directoryMatcher(query);
    const rows = members.filter(member => matches([
      member.member_name, member.excel_id, member.mobile_number,
      member.group ? `Group ${member.group.group_number}` : null,
    ]));
    const leaderIndex = rows.findIndex(member => member.id === ownMemberId);
    if (leaderIndex > 0) {
      const [leader] = rows.splice(leaderIndex, 1);
      rows.unshift(leader);
    }
    return rows;
  }, [members, ownMemberId, query]);
  return <section className="card list-card">
    <div className="toolbar">
      <DirectorySearch label="Search assigned members" placeholder="Search name, phone or member number" value={query} onChange={setQuery} />
      <span style={{color:"var(--muted)",fontSize:13}}>{filtered.length} result{filtered.length===1?"":"s"}</span>
    </div>
    {filtered.length ? filtered.map((member) => {
      const href = callHref(member.mobile_number);
      return (
        <div className="member-row leader-member-row" key={member.id}>
          <div className="member-info">
            <strong>{member.excel_id ? `${member.member_name} (${member.excel_id})` : member.member_name}</strong>
            <span>{href ? member.mobile_number : "Phone unavailable"}</span>
          </div>
          {member.id === ownMemberId ? <span className="badge">Leader</span> :
            href && <a className="button call-small" href={href} aria-label={`Call ${member.member_name}`}><Phone size={17} /> Call</a>}
        </div>
      );
    }) : <div className="empty">{query ? "No assigned members match your search." : "No members are assigned yet."}</div>}
  </section>;
}
