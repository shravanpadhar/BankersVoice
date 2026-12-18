import twilio from "twilio";
import { requireTwilio } from "../config";

/** Twilio Voice access token (Voice grant, outgoing to the TwiML App), 10-minute TTL. */
export function createVoiceToken(identity: string): string {
  const c = requireTwilio();
  const { AccessToken } = twilio.jwt;
  const token = new AccessToken(c.TWILIO_ACCOUNT_SID!, c.TWILIO_API_KEY_SID!, c.TWILIO_API_KEY_SECRET!, { identity, ttl: 600 });
  token.addGrant(new AccessToken.VoiceGrant({ outgoingApplicationSid: c.TWILIO_TWIML_APP_SID!, incomingAllow: false }));
  return token.toJwt();
}

export function twilioClient() {
  const c = requireTwilio();
  return twilio(c.TWILIO_ACCOUNT_SID!, c.TWILIO_AUTH_TOKEN!);
}
