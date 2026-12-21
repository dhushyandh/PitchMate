import Constants from 'expo-constants';
import {Info} from '../components/Info';
export default function About(){
 return <Info title="About Pitchmate" summary="A cricket scorebook for your squad, from the toss to the last ball." sections={[
 ['App version',Constants.expoConfig?.version??'Development build'],
 ['Match day','Score offline, track partnerships and compare innings. Use a registered team to share scoring duties and let spectators follow online.'],
 ['Player records','Link your name in a local squad to track your career. Verified statistics from shared matches are kept separate from local results.']
 ]}/>
}
