import { execFile } from 'node:child_process';
import sharp from 'sharp';

/** Only to compare both ways in the test page. It uses the AWS session of who runs it. */
function aws(args: string[], input = ''): Promise<string> {
  return new Promise((resolve, reject) => {
    const program = execFile(
      'aws',
      [...args, '--region', 'us-east-1', '--output', 'json'],
      { timeout: 20_000 },
      (error, output) => {
        // The error of the program would include the pictures.
        if (error) reject(new Error('AWS did not answer'));
        else resolve(output);
      },
    );
    program.stdin?.end(input);
  });
}

/** Amazon may keep what it analyzes, unless the account says no. */
async function keepsNothing(): Promise<boolean> {
  try {
    const answer = JSON.parse(
      await aws([
        'organizations',
        'describe-effective-policy',
        '--policy-type',
        'AISERVICES_OPT_OUT_POLICY',
      ]),
    ) as { EffectivePolicy: { PolicyContent: string } };
    const { services } = JSON.parse(answer.EffectivePolicy.PolicyContent) as {
      services?: Partial<Record<string, { opt_out_policy?: string }>>;
    };
    return (services?.rekognition ?? services?.default)?.opt_out_policy === 'optOut';
  } catch {
    return false;
  }
}

/** From 0 to 100. Undefined when a picture has no face. */
export async function compareWithAmazon(
  one: Buffer,
  other: Buffer,
): Promise<number | undefined | 'closed'> {
  if (!(await keepsNothing())) return 'closed';
  const bytes = async (file: Buffer) => ({
    Bytes: (await sharp(file).rotate().jpeg({ quality: 90 }).toBuffer()).toString('base64'),
  });
  const input = {
    SourceImage: await bytes(one),
    TargetImage: await bytes(other),
    SimilarityThreshold: 0,
  };
  const answer = JSON.parse(
    await aws(
      ['rekognition', 'compare-faces', '--cli-input-json', 'file:///dev/stdin'],
      JSON.stringify(input),
    ),
  ) as { FaceMatches: { Similarity: number }[] };
  return answer.FaceMatches[0]?.Similarity;
}
