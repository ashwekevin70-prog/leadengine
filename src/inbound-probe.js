// Dec 28: read-only check of what the Amazon key may do, before setting up replies to the comeback address. Changes nothing.
import { q } from './db.js';
const E = process.env;
const note = r => q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at,executed_at,result)
  VALUES('local','probe','aws','-','Amazon check','{}','read only','executed',false,now(),now(),$1)`, [String(r).slice(0, 180)]);
const tryIt = async (label, fn) => { try { await note(`${label}: ${await fn()}`); } catch (e) { await note(`${label}: NO (${e.name}: ${String(e.message).slice(0, 110)})`); } };
export async function probe() {
  const f = await q(`INSERT INTO app_flags(name) VALUES('inbound-probe-1') ON CONFLICT DO NOTHING`); if (!f.rowCount) return null;
  const region = E.AWS_REGION, ses = new (await import('@aws-sdk/client-ses')).SESClient({ region }), S = await import('@aws-sdk/client-ses');
  await note(`region ${region}; sns topics ${String(E.SNS_TOPIC_ARN || 'none').split(':').slice(-1).join()}; bucket ${E.S3_BUCKET ? 'yes' : 'no'}`);
  await tryIt('active rule set', async () => { const r = await ses.send(new S.DescribeActiveReceiptRuleSetCommand({})); return r.Metadata ? `${r.Metadata.Name} with ${r.Rules?.length} rules: ${(r.Rules || []).map(x => (x.Recipients || []).join('/')).join('; ')}` : 'none'; });
  await tryIt('rule sets', async () => (await ses.send(new S.ListReceiptRuleSetsCommand({}))).RuleSets?.map(x => x.Name).join(', ') || 'none');
  await tryIt('domain', async () => { const r = await ses.send(new S.GetIdentityVerificationAttributesCommand({ Identities: ['kevinashwe.com', 'news.kevinashwe.com'] })); return JSON.stringify(Object.fromEntries(Object.entries(r.VerificationAttributes).map(([k, v]) => [k, v.VerificationStatus]))); });
  await tryIt('sns', async () => { const { SNSClient, ListTopicsCommand } = await import('@aws-sdk/client-sns'); return (await new SNSClient({ region }).send(new ListTopicsCommand({}))).Topics.map(t => t.TopicArn.split(':').pop()).join(', ') || 'none'; });
  return 'probe done';
}
