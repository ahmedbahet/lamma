import { AccessToken, RoomServiceClient, TrackSource, WebhookReceiver } from 'livekit-server-sdk';

export type MediaMode = 'listen' | 'audio' | 'video';
export const joinTokenSeconds = 90;

function notFound(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === 'not_found';
}

function mediaPermissions(mode: MediaMode) {
  return {
    canSubscribe: true,
    canPublish: mode !== 'listen',
    canPublishSources:
      mode === 'listen'
        ? []
        : [TrackSource.MICROPHONE, ...(mode === 'video' ? [TrackSource.CAMERA] : [])],
    canPublishData: false,
    canUpdateOwnMetadata: false,
  };
}

export class LiveKit {
  private readonly rooms: RoomServiceClient;
  private readonly receiver: WebhookReceiver;

  constructor(
    private readonly config: { apiUrl: string; socketUrl: string; key: string; secret: string },
  ) {
    this.rooms = new RoomServiceClient(config.apiUrl, config.key, config.secret, {
      requestTimeout: 5,
    });
    this.receiver = new WebhookReceiver(config.key, config.secret);
  }

  async join(room: string, identity: string, mode: MediaMode) {
    const token = new AccessToken(this.config.key, this.config.secret, {
      identity,
      ttl: joinTokenSeconds,
    });
    token.addGrant({
      room,
      roomJoin: true,
      ...mediaPermissions(mode),
    });
    return { url: this.config.socketUrl, token: await token.toJwt() };
  }

  async prepare(room: string, maxParticipants: number) {
    await this.rooms.createRoom({ name: room, maxParticipants });
  }

  async remove(room: string, identity: string) {
    // The exclusive cutoff must reject tokens minted during this same second.
    const revokeTokenTs = BigInt(Math.floor(Date.now() / 1000) + 1);
    await this.rooms.removeParticipant(room, identity, { revokeTokenTs });
  }

  async updatePublishing(room: string, identity: string, mode: MediaMode) {
    try {
      await this.rooms.updateParticipant(room, identity, { permission: mediaPermissions(mode) });
    } catch (error) {
      // Offline participants will receive the new publishing permissions when they join.
      if (!notFound(error)) throw error;
    }
  }

  async muteMicrophone(room: string, identity: string) {
    const participant = await this.rooms.getParticipant(room, identity).catch((error: unknown) => {
      if (!notFound(error)) throw error;
      return null;
    });
    if (!participant) return;
    for (const track of participant.tracks) {
      if (track.source === TrackSource.MICROPHONE && !track.muted) {
        await this.rooms.mutePublishedTrack(room, identity, track.sid, true);
      }
    }
  }

  async close(room: string) {
    await this.rooms.deleteRoom(room).catch((error: unknown) => {
      if (!notFound(error)) throw error;
    });
  }

  async receive(body: Buffer, signature: string) {
    return this.receiver.receive(body.toString('utf8'), signature);
  }
}
