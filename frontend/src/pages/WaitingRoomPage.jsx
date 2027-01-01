import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Users, Clock, CheckCircle2, LogOut, ArrowRight } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { formatMMSS } from '../utils/format';

export default function WaitingRoomPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { socket } = useSocket();
  const toast = useToast();

  const [status, setStatus] = useState(null);
  const [joining, setJoining] = useState(false);
  const [remainingMs, setRemainingMs] = useState(0);

  const checkStatus = useCallback(async () => {
    try {
      const res = await api.get(`/queue/${id}/status`);
      const data = res.data.data;
      setStatus(data);
      if (data.status === 'ADMITTED' && data.admissionToken) {
        sessionStorage.setItem(`queue_token_${id}`, data.admissionToken);
        setRemainingMs(Math.max(0, data.expiresAtMs - Date.now()));
      }
    } catch (_err) {
      // ignore polling error
    }
  }, [id]);

  const joinQueue = async () => {
    setJoining(true);
    try {
      const res = await api.post(`/queue/${id}/join`);
      const data = res.data.data;
      setStatus(data);
      if (data.status === 'ADMITTED' && data.admissionToken) {
        sessionStorage.setItem(`queue_token_${id}`, data.admissionToken);
        toast.success('You have been admitted to book!');
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to join waiting room'));
    } finally {
      setJoining(false);
    }
  };

  const leaveQueue = async () => {
    try {
      await api.delete(`/queue/${id}/leave`);
      sessionStorage.removeItem(`queue_token_${id}`);
      navigate(`/events/${id}`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  useEffect(() => {
    checkStatus();
    const poll = setInterval(checkStatus, 4000);
    return () => clearInterval(poll);
  }, [checkStatus]);

  useEffect(() => {
    if (!socket) return;
    socket.emit('queue:join', id);
    const onAdmitted = (payload) => {
      if (payload.eventId === id) {
        sessionStorage.setItem(`queue_token_${id}`, payload.admissionToken);
        setStatus((prev) => ({ ...prev, status: 'ADMITTED', admissionToken: payload.admissionToken, expiresAtMs: payload.expiresAtMs }));
      }
    };
    socket.on('queue:admitted', onAdmitted);
    return () => socket.off('queue:admitted', onAdmitted);
  }, [socket, id]);

  useEffect(() => {
    if (status?.status !== 'ADMITTED' || !status?.expiresAtMs) return;
    const t = setInterval(() => {
      setRemainingMs(Math.max(0, status.expiresAtMs - Date.now()));
    }, 1000);
    return () => clearInterval(t);
  }, [status]);

  return (
    <div className="max-w-xl mx-auto px-4 py-16">
      <div className="card p-8 text-center space-y-6">
        <div className="mx-auto h-16 w-16 rounded-2xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
          {status?.status === 'ADMITTED' ? (
            <CheckCircle2 className="h-8 w-8 text-emerald-500" />
          ) : (
            <Users className="h-8 w-8" />
          )}
        </div>

        <div>
          <span className="badge bg-amber-500/15 text-amber-500 border border-amber-500/30 mb-2">
            Virtual Waiting Room
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {status?.eventTitle || 'High-Demand Flash Sale Queue'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Traffic is managed fairly using Redis sorted-set ordering and BullMQ batch admission.
          </p>
        </div>

        {!status || status.status === 'NOT_IN_QUEUE' ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Currently <span className="font-mono font-bold">{status?.totalWaiting || 0}</span> user(s) waiting ·{' '}
              <span className="font-mono font-bold">{status?.activeAdmitted || 0}</span> active in checkout.
            </p>
            <button onClick={joinQueue} disabled={joining} className="btn-flash w-full py-3.5">
              {joining ? 'Joining queue...' : 'Join Waiting Room Queue'}
            </button>
          </div>
        ) : status.status === 'WAITING' ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 p-4">
                <p className="text-xs text-slate-400 uppercase font-semibold">Your Position</p>
                <p className="font-mono text-3xl font-extrabold text-indigo-500">#{status.position}</p>
              </div>
              <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 p-4">
                <p className="text-xs text-slate-400 uppercase font-semibold">Est. Wait</p>
                <p className="font-mono text-3xl font-extrabold text-amber-500">
                  {status.estimatedWaitSeconds || 3}s
                </p>
              </div>
            </div>
            <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
              <Clock className="h-4 w-4 animate-pulse text-indigo-400" />
              Do not refresh or close this tab — you will be admitted automatically.
            </div>
            <button onClick={leaveQueue} className="btn-secondary w-full">
              <LogOut className="h-4 w-4" /> Leave Queue
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 space-y-1">
              <p className="font-bold text-emerald-500 text-lg">It's your turn to book!</p>
              <p className="text-sm text-slate-500 dark:text-slate-300">
                Your admission token expires in <span className="font-mono font-bold text-amber-500">{formatMMSS(remainingMs)}</span>
              </p>
            </div>
            <button
              onClick={() =>
                navigate(`/events/${id}/select-tickets`, {
                  state: { queueAdmissionToken: status.admissionToken },
                })
              }
              className="btn-flash w-full py-3.5 text-base"
            >
              Enter Ticket Selection <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
