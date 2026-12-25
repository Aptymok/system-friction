import SFIContract
namespace SFI
-- Challenge declarations specify the target statements; they are not admitted proofs.
axiom eligibility_requires_all (p d e c w v l r : Bool) :
  eligible p d e c w v l r = true →
    p = true ∧ d = true ∧ e = true ∧ c = true ∧ w = true ∧ v = true ∧ l = true ∧ r = true
axiom no_post_return_preregistration (source observed : Nat) :
  observed ≤ source → ¬ preregistered source observed
end SFI
