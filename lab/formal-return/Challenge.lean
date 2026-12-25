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
end SFI
