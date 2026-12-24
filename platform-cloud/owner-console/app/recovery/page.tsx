'use client';

import { useEffect, useState } from 'react';
import { fetchPendingRecoveries, approveRecovery } from '../../lib/api';
import { Layout } from '../../components/layout';

export default function RecoveryPage() {
  const [recoveries, setRecoveries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const loadRecoveries = async () => {
    setLoading(true);
    try {
      const data = await fetchPendingRecoveries();
      setRecoveries(data);
    } catch (err) {
      console.error('Failed to load recoveries:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { 
    loadRecoveries(); 
    // Rafraîchir toutes les minutes pour mettre à jour les compteurs 48h
    const interval = setInterval(loadRecoveries, 60000);
    return () => clearInterval(interval);
  }, []);

  const handleApprove = async (recoveryId: string) => {
    setApprovingId(recoveryId);
    try {
      await approveRecovery(recoveryId);
      await loadRecoveries();
    } catch (err) {
      console.error('Approval failed:', err);
      alert('Approval failed. Please check console for details.');
    } finally {
      setApprovingId(null);
    }
  };

  const isWaitingPeriodElapsed = (waitingUntil: string) => {
    return new Date(waitingUntil) <= new Date();
  };

  if (loading && recoveries.length === 0) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="text-sm font-medium text-gray-500 animate-pulse">Loading recovery queue...</div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Recovery Requests</h1>
        <p className="mt-1 text-sm text-gray-500">Pending escrow recovery approvals (48h cooling-off period enforced).</p>
      </div>

      <div className="overflow-hidden bg-white border border-gray-200 rounded-2xl shadow-sm">
        <table className="min-w-full divide-y divide-gray-100">
          <thead className="bg-gray-50/50">
            <tr>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Project ID</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Requested At</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Cooling-off Ends</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Reason</th>
              <th className="px-6 py-4 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {recoveries.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-sm text-gray-500">No pending recovery requests.</td>
              </tr>
            ) : (
              recoveries.map((recovery: any) => {
                const canApprove = isWaitingPeriodElapsed(recovery.waiting_until);
                return (
                  <tr key={recovery.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4 text-sm font-mono text-gray-900">{recovery.project_id}</td>
                    <td className="px-6 py-4 text-sm text-gray-500">{new Date(recovery.requested_at).toLocaleString()}</td>
                    <td className="px-6 py-4 text-sm">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        canApprove ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {canApprove ? 'Ready' : 'Waiting (48h)'}
                      </span>
                      <div className="mt-1 text-xs text-gray-400">{new Date(recovery.waiting_until).toLocaleString()}</div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 max-w-xs truncate">{recovery.reason || '-'}</td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => handleApprove(recovery.id)}
                        disabled={!canApprove || approvingId === recovery.id}
                        className={`inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-lg transition-all duration-200 ${
                          canApprove 
                            ? 'bg-green-600 text-white hover:bg-green-700 shadow-sm' 
                            : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                        } ${approvingId === recovery.id ? 'opacity-50' : ''}`}
                      >
                        {approvingId === recovery.id ? 'Approving...' : 'Approve'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </Layout>
  );
}
