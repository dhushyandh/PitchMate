import {Info} from '../components/Info';
export default function Terms(){
 return <Info title="Terms & conditions" summary="Keep scores accurate and respect every player’s privacy." sections={[
 ['Using Pitchmate','Only enter or share information you have permission to use. Use your own account and keep sign-in credentials, invite links and team codes private.'],
 ['Team access','Registered team creators manage the roster and assign roles. Captain and wicketkeeper labels do not grant scoring access. Only the designated scorer may update a shared match. Do not bypass access controls or disrupt other matches.'],
 ['Match decisions','Agree on match rules before play. Review each innings and resolve disputes with the organisers before confirming a result. Pitchmate records decisions made by scorers.'],
 ['Connectivity and recovery','Local scoring works offline. Shared scores need a connection. Check a pending update before entering the same ball again. Keep a separate copy of important results and check backups before changing devices.'],
 ['Changes and support','Features and availability may change between builds. Review these terms when updating. If you disagree, stop using the service and contact the operator who supplied your build.']
 ]}/>
}
