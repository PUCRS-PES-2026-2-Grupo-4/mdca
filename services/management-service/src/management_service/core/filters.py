def check_if_matches_filter(instance: dict, filter: dict) -> bool:
    for f in filter:
        if f in instance:
            if filter[f] != instance[f]:
                return False
    return True