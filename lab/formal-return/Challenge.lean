import SFIContract
namespace SFI
-- Trusted challenge statements are genuine theorems, independently established.
theorem eligibility_requires_all (p d e c w v l r : Bool) :
  eligible p d e c w v l r = true →
    p = true ∧ d = true ∧ e = true ∧ c = true ∧ w = true ∧ v = true ∧ l = true ∧ r = true := by
  cases r <;> cases l <;> cases v <;> cases w <;> cases c <;> cases e <;> cases d <;> cases p <;>
    decide

theorem no_post_return_preregistration (source observed : Nat) :
  observed ≤ source → ¬ preregistered source observed :=
  fun h hp => Nat.not_lt_of_ge h hp.2.2
theorem pte_missing_admission_abstains (p : PTEInput) (h : pteAdmissible p = false) :
    pteVerdict p = .abstain := by
  unfold pteVerdict
  rw [if_pos h]

theorem pte_self_measurement_rejected (p : PTEInput) (h : p.theoryActor = p.measurementActor) :
    pteAdmissible p = false := by
  unfold pteAdmissible
  simp_all

theorem pte_unmatched_endpoint_rejected (p : PTEInput) (h : p.coldDigest ≠ p.incrementalDigest) :
    pteAdmissible p = false := by
  unfold pteAdmissible
  simp_all

theorem pte_incomplete_controls_rejected (p : PTEInput) (h : p.controlsComplete = false) :
    pteAdmissible p = false := by
  unfold pteAdmissible
  simp_all

theorem pte_insufficient_lower_bound_cannot_support (p : PTEInput) (h : ¬ p.minimumBps < p.lowerBps) :
    pteVerdict p ≠ .supports := by
  unfold pteVerdict
  simp only [h, if_false]
  split
  · decide
  · split <;> decide

theorem pte_no_common_support_rejected (p : PTEInput) (h : p.commonSupport = false) :
    pteAdmissible p = false := by
  unfold pteAdmissible
  simp_all

theorem pte_mismatched_samples_rejected (p : PTEInput) (h : p.m0Samples ≠ p.m1Samples) :
    pteAdmissible p = false := by
  unfold pteAdmissible
  simp_all

theorem pte_unsealed_prereg_rejected (p : PTEInput) (h : p.externallyTimestamped = false) :
    pteAdmissible p = false := by
  unfold pteAdmissible
  simp_all

theorem pte_chronology_rejected (p : PTEInput) (h : p.observationSequence ≤ p.preregSequence) :
    pteAdmissible p = false := by
  have impossible : ¬ (0 < p.preregSequence ∧ p.preregSequence < p.observationSequence) :=
    fun hp => Nat.not_lt_of_ge h hp.2
  have hd : decide (0 < p.preregSequence ∧ p.preregSequence < p.observationSequence) = false := by
    simp [impossible]
  unfold pteAdmissible
  rw [hd]
  simp

theorem pte_mismatched_targets_rejected (p : PTEInput) (h : p.m0Target ≠ p.m1Target) :
    pteAdmissible p = false := by
  unfold pteAdmissible
  simp_all

theorem pte_self_review_rejected (p : PTEInput) (h : p.theoryActor = p.reviewerActor) :
    pteAdmissible p = false := by
  unfold pteAdmissible
  simp_all

theorem pte_review_measurement_same_actor_rejected (p : PTEInput) (h : p.measurementActor = p.reviewerActor) :
    pteAdmissible p = false := by
  unfold pteAdmissible
  simp_all

theorem pte_invalid_interval_rejected (p : PTEInput) (h : ¬ p.lowerBps ≤ p.pointBps) :
    pteAdmissible p = false := by
  have impossible : ¬ (0 < p.minimumBps ∧ p.lowerBps ≤ p.pointBps ∧ p.pointBps ≤ p.upperBps) :=
    fun hp => h hp.2.1
  have hd : decide (0 < p.minimumBps ∧ p.lowerBps ≤ p.pointBps ∧ p.pointBps ≤ p.upperBps) = false := by
    simp [impossible]
  unfold pteAdmissible
  rw [hd]
  simp

theorem pte_invalid_upper_interval_rejected (p : PTEInput) (h : ¬ p.pointBps ≤ p.upperBps) :
    pteAdmissible p = false := by
  have impossible : ¬ (0 < p.minimumBps ∧ p.lowerBps ≤ p.pointBps ∧ p.pointBps ≤ p.upperBps) :=
    fun hp => h hp.2.2
  have hd : decide (0 < p.minimumBps ∧ p.lowerBps ≤ p.pointBps ∧ p.pointBps ≤ p.upperBps) = false := by
    simp [impossible]
  unfold pteAdmissible
  rw [hd]
  simp

end SFI
