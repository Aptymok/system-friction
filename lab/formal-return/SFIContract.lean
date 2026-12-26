import Init
namespace SFI
/-- Boolean abstraction of the eight runtime prerequisite predicates. -/
def eligible (prediction discriminator expected contrary window validation declared verified : Bool) : Bool :=
  prediction && discriminator && expected && contrary && window && validation && declared && verified
/-- Positive event sequence indices in institutional ordering. -/
def preregistered (source observed : Nat) : Prop :=
  0 < source ∧ 0 < observed ∧ source < observed
/-- The comparison certificate binds roles, samples, target, artefact, preregistration
and independently measured controls. Strings are identifiers, not proof of identity. -/
structure PTEInput where
  theoryActor : Nat
  measurementActor : Nat
  reviewerActor : Nat
  preregSequence : Nat
  observationSequence : Nat
  coldDigest : String
  incrementalDigest : String
  m0Samples : String
  m1Samples : String
  m0Target : String
  m1Target : String
  measurementIndependent : Bool
  controlsComplete : Bool
  commonSupport : Bool
  holdoutFrozen : Bool
  sourceReferencesVerified : Bool
  externallyTimestamped : Bool
  lowerBps : Int
  pointBps : Int
  upperBps : Int
  minimumBps : Int

def pteAdmissible (p : PTEInput) : Bool :=
  (p.theoryActor != p.measurementActor) && (p.theoryActor != p.reviewerActor) &&
  (p.measurementActor != p.reviewerActor) &&
  (decide (0 < p.preregSequence ∧ p.preregSequence < p.observationSequence)) &&
  (p.coldDigest != "") && (p.coldDigest == p.incrementalDigest) &&
  (p.m0Samples != "") && (p.m0Samples == p.m1Samples) &&
  (p.m0Target != "") && (p.m0Target == p.m1Target) &&
  p.measurementIndependent && p.controlsComplete && p.commonSupport && p.holdoutFrozen &&
  p.sourceReferencesVerified && p.externallyTimestamped &&
  decide (0 < p.minimumBps ∧ p.lowerBps ≤ p.pointBps ∧ p.pointBps ≤ p.upperBps)

inductive PTEVerdict where
  | abstain | supports | belowMinimum | inconclusive
  deriving DecidableEq

/-- A deliberately conservative decision for a positive minimum effect.
Never an empirical claim; callers must independently substantiate every field. -/
def pteVerdict (p : PTEInput) : PTEVerdict :=
  if pteAdmissible p = false then .abstain
  else if p.minimumBps < p.lowerBps then .supports
  else if p.upperBps < p.minimumBps then .belowMinimum
  else .inconclusive

/-- S21: an identical content-only pair receives one common Boolean guess.
With one original and one reconstruction, exactly one classification is correct. -/
def contentPairCorrect (guessOriginal : Bool) : Nat :=
  (if guessOriginal then 1 else 0) + (if guessOriginal then 0 else 1)

/-- Numerator of the exposed balanced paired-corpus upper bound; denominator 2*n. -/
def contentCeilingNumerator (n changed : Nat) : Nat := n + changed

/-- Integer abstraction of the interval comparison with uncertainty already
propagated into low/high. This is a mathematical rule, not sensor validation. -/
inductive GroundingIntervalVerdict where
  | supports | refutes | inconclusive
  deriving DecidableEq

def groundingAtMost (low high limit : Int) : GroundingIntervalVerdict :=
  if high ≤ limit then .supports
  else if limit < low then .refutes
  else .inconclusive

def groundingAtLeast (low high limit : Int) : GroundingIntervalVerdict :=
  if limit ≤ low then .supports
  else if high < limit then .refutes
  else .inconclusive

/-- Readiness for independent review only; levels 3/4/5 correspond to claim scope.
The input Boolean is a declared no-circularity gate, not a proof of provenance. -/
def groundingReady (claim : Nat) (l1 l2 l3 l4 l5 noCircular : Bool) : Bool :=
  noCircular && l1 && l2 && l3 &&
    ((claim == 3) || ((claim == 4) && l4) || ((claim == 5) && l4 && l5))

/-- Additional claim-readiness requirement, not a proof of identifiability.
A separate externally reviewed assessment is still needed. -/
def instrumentClaimReady (levelsReady identificationReady : Bool) : Bool :=
  levelsReady && identificationReady

end SFI
