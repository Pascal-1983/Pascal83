import { Phone } from "lucide-react";
import { callHref } from "@/lib/phone";

export type MemberLeader = { leader_name: string; mobile_number: string };
export type MemberOfficer = { office: string; full_name: string; mobile_number: string | null };

export function MemberContacts({
  leader,
  officers,
  leaderUnavailable = false,
  officersUnavailable = false,
}: {
  leader: MemberLeader | null;
  officers: MemberOfficer[];
  leaderUnavailable?: boolean;
  officersUnavailable?: boolean;
}) {
  const leaderCall = callHref(leader?.mobile_number);
  return <>
    <section className="leader-box" aria-label="Your assigned leader">
      <span className="eyebrow">Your assigned leader</span>
      {leader ? <>
        <h2>{leader.leader_name}</h2>
        <div className="phone">{leaderCall ? leader.mobile_number : "Phone unavailable"}</div>
        {leaderCall && <a className="button button-green button-full" href={leaderCall}>
          <Phone size={20} aria-hidden="true" /> Call leader
        </a>}
      </> : (
        <p className="alert" style={{ marginTop: 16 }}>
          {leaderUnavailable ? "Leader details are temporarily unavailable." : "A leader has yet to be assigned."}
        </p>
      )}
    </section>
    <OfficeBearerContacts officers={officers} unavailable={officersUnavailable} />
  </>;
}

export function OfficeBearerContacts({ officers, unavailable = false }: {
  officers: MemberOfficer[];
  unavailable?: boolean;
}) {
  return (
    <section className="officials-section" aria-label="Association Leadership">
      <h2 className="officials-title">Association Leadership</h2>
      {unavailable ? <p className="alert">Leadership contacts are temporarily unavailable.</p> : (
        <div className="officials-grid">
          {(["president", "secretary", "treasurer"] as const).map(office => {
            const person = officers.find(item => item.office === office);
            const href = callHref(person?.mobile_number);
            return <div className="official-card" key={office}>
              <span>{office}</span>
              <strong>{person?.full_name || "Not configured"}</strong>
              {href ? <a href={href} aria-label={`Call the ${office}`}>{person?.mobile_number} · Call</a> :
                person && <small>Phone unavailable</small>}
            </div>;
          })}
        </div>
      )}
    </section>
  );
}
