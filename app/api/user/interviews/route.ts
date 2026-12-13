import { NextResponse } from 'next/server';
import {
  buildBookedSlotsByDate,
  getWorkspaceForUser,
  runMissedInterviewsSweep,
  upsertInterviewForUser,
} from '@/serverStore';
import { requireAuthenticatedUser } from '@/src/server/geminiHelpers';
import type { InterviewRecord } from '@/src/types/ats';

export async function POST(req: Request) {
  const authResult = await requireAuthenticatedUser(req);
  if ('response' in authResult) return authResult.response;
  try {
    const body = (await req.json()) as { interview?: InterviewRecord };
    if (!body.interview) {
      return NextResponse.json({ error: 'Interview payload is required.' }, { status: 400 });
    }
    await runMissedInterviewsSweep().catch(() => 0);

    const workspace = await getWorkspaceForUser(authResult.user);
    const bookedSlots = buildBookedSlotsByDate(workspace.interviews);
    const existingSameId = workspace.interviews.find((i) => i.id === body.interview?.id);
    const dateSlots = bookedSlots[body.interview.scheduledDate] || [];
    if (
      dateSlots.includes(body.interview.startTime) &&
      (!existingSameId ||
        existingSameId.scheduledDate !== body.interview.scheduledDate ||
        existingSameId.startTime !== body.interview.startTime)
    ) {
      return NextResponse.json(
        { error: 'This interview slot is already booked. Please pick another slot.' },
        { status: 409 }
      );
    }

    const result = await upsertInterviewForUser(authResult.user.id, body.interview);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to schedule interview.' },
      { status: 500 }
    );
  }
}
